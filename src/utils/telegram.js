// ========================================================
// ابزارهای ارتباطی بومی با API تلگرام (بهینه شده برای Serverless)
// ========================================================

/**
 * ارسال درخواست به API تلگرام با استفاده از fetch بومی
 */
async function callTelegramApi(token, method, payload) {
  const url = `https://api.telegram.org/bot${token}/${method}`;
  
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(`Telegram API Error (${method}): ${response.status} - ${JSON.stringify(errorData)}`);
  }

  return response.json();
}

/**
 * ارسال پیام متنی ساده یا به همراه کیبورد شیشه‌ای (Inline Keyboard)
 * @param {string} token - توکن ربات تلگرام
 * @param {string|number} chatId - آی‌دی چت ادمین
 * @param {string} text - متن پیام (پشتیبانی از Markdown V2)
 * @param {Array} inlineButtons - آرایه‌ای از دکمه‌های شیشه‌ای (اختیاری)
 */
export async function sendMessage(token, chatId, text, inlineButtons = null) {
  const payload = {
    chat_id: chatId,
    text: text,
    parse_mode: 'MarkdownV2', // برای خوانایی بهتر متن‌ها و فاکتورها
  };

  if (inlineButtons && inlineButtons.length > 0) {
    payload.reply_markup = {
      inline_keyboard: inlineButtons
    };
  }

  return callTelegramApi(token, 'sendMessage', payload);
}

/**
 * ویرایش پیام‌های قبلی (برای تغییر منوها بدون فرستادن پیام جدید و شلوغ شدن چت)
 */
export async function editMessageText(token, chatId, messageId, text, inlineButtons = null) {
  const payload = {
    chat_id: chatId,
    message_id: messageId,
    text: text,
    parse_mode: 'MarkdownV2',
  };

  if (inlineButtons && inlineButtons.length > 0) {
    payload.reply_markup = {
      inline_keyboard: inlineButtons
    };
  }

  return callTelegramApi(token, 'editMessageText', payload);
}

/**
 * ارسال پاسخ به کلیک دکمه‌های شیشه‌ای (تایید دریافت کلیک برای حذف حالت لودینگ دکمه)
 */
export async function answerCallbackQuery(token, callbackQueryId, text = null) {
  const payload = { callback_query_id: callbackQueryId };
  if (text) payload.text = text;
  return callTelegramApi(token, 'answerCallbackQuery', payload);
}

/**
 * ابزار کمکی برای اسکپ کردن کاراکترهای خاص در فرمت MarkdownV2 تلگرام
 * (تلگرام روی این کاراکترها حساس است و اگر اسکپ نشوند پیام ارسال نمی‌شود)
 */
export function escapeMarkdown(text) {
  if (!text) return '';
  return String(text).replace(/[_*\[\]()~`>#+\-=|{}.!]/g, '\\$&');
}