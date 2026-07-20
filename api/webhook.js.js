import { handleCommands } from '../src/bot/commands.js';
import { handleActions } from '../src/bot/actions.js';
import { handleWizardStep, getAdminState, setAdminState } from '../src/bot/wizard.js';
import { sendMessage, escapeMarkdown } from '../src/utils/telegram.js';

export default async function handler(request) {
  // برای امنیت بیشتر، مطمئن می‌شویم درخواست‌ها فقط به روش POST می‌آیند
  if (request.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  try {
    // خواندن توکن ربات از متغیرهای محیطی استاندارد Node.js در ورسل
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

      // الف) ابتدا بررسی می‌کنیم که آیا دستور اصلی مثل /start یا ریست فرستاده شده؟
      const isCommandHandled = await handleCommands(BOT_TOKEN, chatId, text);
      if (isCommandHandled) {
        return new Response('OK', { status: 200 });
      }

      // ب) اگر دستور اصلی نبود، وضعیت فعلی ادمین را در سیستم ویزارد چک می‌کنیم
      const adminState = await getAdminState(chatId);
      
      if (adminState && adminState.state !== 'IDLE') {
        // ادمین وسط یک فرآیند (مثل ثبت قرارداد یا سرچ) است؛ پیام را به گام بعدی هدایت می‌کنیم
        const result = await handleWizardStep(chatId, text, update.message);
        
        if (result) {
          // به‌روزرسانی وضعیت و داده‌های موقت ادمین برای گام بعدی
          await setAdminState(chatId, result.nextState, result.updatedData || {});
          
          // نمایش هوشمند دکمه انصراف فقط در گام‌های میانی ویزارد
          const replyMarkup = result.nextState !== 'IDLE' 
            ? [[{ text: '❌ انصراف و بازگشت', callback_data: 'action_cancel' }]]
            : null;

          // نکته: نتیجه‌ی بازگشتی از ویزارد پیش‌فرض فرمت شده است، آن را مجدداً escape نمی‌کنیم
          await sendMessage(BOT_TOKEN, chatId, result.response, replyMarkup);
        }
        return new Response('OK', { status: 200 });
      }

      // ج) اگر ادمین در هیچ وضعیتی نبود و پیام نامفهوم فرستاد
      await sendMessage(
        BOT_TOKEN, 
        chatId, 
        escapeMarkdown("⚠️ متوجه این دستور نشدم. برای برگشت به منوی اصلی از دستور /start استفاده کنید.")
      );
    }

    return new Response('OK', { status: 200 });
  } catch (error) {
    // مدیریت خطاها برای جلوگیری از کرش کردن و قفل شدن سرورلس
    console.error('Error handling webhook update:', error);
    return new Response(`Internal Error: ${error.message}`, { status: 500 });
  }
}