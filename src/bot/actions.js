import { editMessageText, answerCallbackQuery, escapeMarkdown } from '../utils/telegram.js';
import { setAdminState, WIZARD_STATES, clearAdminState } from './wizard.js';

/**
 * مدیریت کلیک روی دکمه‌های شیشه‌ای (Callback Queries)
 * @param {string} token - توکن ربات
 * @param {object} callbackQuery - آبجکت کالبک دریافتی از تلگرام
 */
export async function handleActions(token, callbackQuery) {
  const chatId = callbackQuery.message.chat.id;
  const messageId = callbackQuery.message.message_id;
  const actionData = callbackQuery.data;
  const queryId = callbackQuery.id;

  // ۱. تایید فوری دریافت کلیک برای ادمین (حذف حالت لودینگ دکمه)
  await answerCallbackQuery(token, queryId);

  // ۲. مدیریت دکمه‌های منوی اصلی
  switch (actionData) {
    case 'menu_new_contract':
      // تغییر وضعیت به اولین مرحله ثبت قرارداد (انتظار برای مشخصات مشتری)
      await setAdminState(chatId, WIZARD_STATES.CONTRACT_WAITING_FOR_CUSTOMER, {});
      
      await editMessageText(
        token,
        chatId,
        messageId,
        escapeMarkdown(
          "📝 فرآیند ثبت قرارداد جدید آغاز شد‌.\n\n" +
          "لطفاً کدملی مشتری را وارد کنید (یا بخشی از نام و نام‌خانوادگی او را جهت جستجو تایپ کنید):"
        ),
        [[{ text: '❌ انصراف و بازگشت', callback_data: 'action_cancel' }]]
      );
      return true;

    case 'menu_return_contract':
      // تغییر وضعیت به انتظار برای دریافت کد کالا جهت بازگشت
      await setAdminState(chatId, WIZARD_STATES.RETURN_WAITING_FOR_PRODUCT, {});
      
      await editMessageText(
        token,
        chatId,
        messageId,
        escapeMarkdown(
          "📥 فرآیند ثبت بازگشت و تسویه کالا\n\n" +
          "لطفاً شناسه ۳ یا ۴ رقمی محصولی که مشتری آورده است را وارد کنید:"
        ),
        [[{ text: '❌ انصراف و بازگشت', callback_data: 'action_cancel' }]]
      );
      return true;

    case 'menu_search_product':
      // تغییر وضعیت به انتظار برای سرچ کالا
      await setAdminState(chatId, WIZARD_STATES.SEARCH_PRODUCT_WAITING, {});
      
      await editMessageText(
        token,
        chatId,
        messageId,
        escapeMarkdown(
          "🔍 جستجوی محصول\n\n" +
          "لطفاً شناسه محصول، نام، برند یا مدل مورد نظر خود را تایپ کنید:"
        ),
        [[{ text: '❌ انصراف و بازگشت', callback_data: 'action_cancel' }]]
      );
      return true;

    case 'menu_search_customer':
      // تغییر وضعیت به انتظار برای سرچ مشتری
      await setAdminState(chatId, WIZARD_STATES.SEARCH_CUSTOMER_WAITING, {});
      
      await editMessageText(
        token,
        chatId,
        messageId,
        escapeMarkdown(
          "👥 جستجوی مشتری\n\n" +
          "لطفاً کدملی یا نام و نام‌خانوادگی مشتری را جهت جستجو تایپ کنید:"
        ),
        [[{ text: '❌ انصراف و بازگشت', callback_data: 'action_cancel' }]]
      );
      return true;

    case 'menu_report_inventory':
      // تغییر وضعیت به انتظار برای ماژول گزارش‌گیری انبار
      await setAdminState(chatId, WIZARD_STATES.REPORT_INVENTORY_WAITING, {});
      
      await editMessageText(
        token,
        chatId,
        messageId,
        escapeMarkdown(
          "📊 گزارش وضعیت انبار\n\n" +
          "لطفاً یکی از کلمات کلیدی زیر را برای فیلتر وضعیت ارسال کنید:\n" +
          "• موجود (برای کالاهای آماده اجاره)\n" +
          "• مشتری (برای کالاهای دست مشتری)\n" +
          "• خراب (برای کالاهای معیوب)\n" +
          "• همه (برای دریافت آمار کل انبار)"
        ),
        [[{ text: '❌ انصراف و بازگشت', callback_data: 'action_cancel' }]]
      );
      return true;

    case 'action_cancel':
      // لغو فرآیند فعلی و بازگشت به منوی اصلی
      await clearAdminState(chatId);
      
      await editMessageText(
        token,
        chatId,
        messageId,
        escapeMarkdown("🔄 عملیات لغو شد. به منوی اصلی بازگشتید. لطفاً یک گزینه را انتخاب کنید:"),
        [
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
        ]
      );
      return true;

    default:
      // مدیریت درخواست‌های ناشناخته یا توسعه‌های آینده
      return false;
  }
}