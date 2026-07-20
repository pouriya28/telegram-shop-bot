import { handleCommands } from './src/bot/commands.js';
import { handleActions } from './src/bot/actions.js';
import { handleWizardStep, getAdminState, setAdminState } from './src/bot/wizard.js';
import { sendMessage, escapeMarkdown } from './src/utils/telegram.js';

export default async function handler(request) {
  // برای امنیت بیشتر، مطمئن می‌شویم درخواست‌ها فقط به روش POST می‌آیند
  if (request.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  try {
    // خواندن توکن ربات از متغیرهای محیطی
    const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
    if (!BOT_TOKEN) {
      return new Response('Bot token missing in environment configuration', { status: 500 });
    }

    // باز کردن بدنه درخواست تلگرام
    const update = await request.json();

    // ۱. اگر درخواست مربوط به کلیک روی دکمه‌های شیشه‌ای باشد (Callback Query)
    if (update.callback_query) {
      await handleActions(BOT_TOKEN, update.callback_query);
      return new Response('OK', { status: 200 });
    }

    // ۲. اگر درخواست یک پیام عادی (متن، عکس و...) باشد
    if (update.message) {
      const chatId = update.message.chat.id;
      const text = update.message.text;

      // الف) بررسی دستورات اصلی مثل /start
      const isCommandHandled = await handleCommands(BOT_TOKEN, chatId, text);
      if (isCommandHandled) {
        return new Response('OK', { status: 200 });
      }

      // ب) بررسی وضعیت ادمین در سیستم ویزارد
      const adminState = await getAdminState(chatId);
      
      if (adminState && adminState.state !== 'IDLE') {
        const result = await handleWizardStep(chatId, text, update.message);
        
        if (result) {
          await setAdminState(chatId, result.nextState, result.updatedData || {});
          
          const replyMarkup = result.nextState !== 'IDLE' 
            ? [[{ text: '❌ انصراف و بازگشت', callback_data: 'action_cancel' }]]
            : null;

          await sendMessage(BOT_TOKEN, chatId, result.response, replyMarkup);
        }
        return new Response('OK', { status: 200 });
      }

      // ج) اگر پیام نامفهوم بود
      await sendMessage(
        BOT_TOKEN, 
        chatId, 
        escapeMarkdown("⚠️ متوجه این دستور نشدم. برای برگشت به منوی اصلی از دستور /start استفاده کنید.")
      );
    }

    return new Response('OK', { status: 200 });
  } catch (error) {
    console.error('Error handling webhook update:', error);
    return new Response(`Internal Error: ${error.message}`, { status: 500 });
  }
}