import { sendMessage, escapeMarkdown } from '../utils/telegram.js';
import { setAdminState, WIZARD_STATES, clearAdminState } from './wizard.js';

/**
 * هندل کردن دستورات متنی اصلی و ورودی‌های منوی اصلی ربات
 * @param {string} token - توکن ربات
 * @param {string|number} chatId - آی‌دی چت ادمین
 * @param {string} text - متن پیام ارسالی ادمین
 */
export async function handleCommands(token, chatId, text) {
  const cleanText = text ? text.trim() : '';

  // ۱. دستور شروع یا ریست کردن ربات
  if (cleanText === '/start' || cleanText === '🔄 ریست سیستم') {
    await clearAdminState(chatId); // بازگشت به حالت اولیه
    
    const welcomeMessage = escapeMarkdown(
      "👋 سلام به سیستم مدیریت اجاره ابزار خوش آمدید\.\n" +
      "لطفاً یکی از گزینه‌های زیر را برای شروع انتخاب کنید:"
    );

    // طراحی منوی اصلی به صورت دکمه‌های شیشه‌ای تفکیک‌شده
    const mainMenuButtons = [
      [
        { text: '📝 ثبت قرارداد جدید', callback_data: 'menu_new_contract' },
        { text: '📥 ثبت بازگشت و تسویه', callback_data: 'menu_return_contract' }
      ],
      [
        { text: '🔍 جستجوی محصول', callback_data: 'menu_search_product' },
        { text: '👥 جستجوی مشتری', callback_data: 'menu_search_customer' }
      ],
      [
        { text: '📊 گزارش وضعیت انبار', callback_data: 'menu_report_inventory' }
      ]
    ];

    await sendMessage(token, chatId, welcomeMessage, mainMenuButtons);
    return true;
  }

  // ۲. مدیریت درخواست‌های مستقیم در صورت وارد کردن دستورات متنی دیگر
  // اگر سیستم دستور خاصی را نشناسد و ادمین هم در وضعیت ویزارد نباشد، راهنمایی منوی اصلی را ارسال می‌کند
  return false;
}