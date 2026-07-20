import { eq, like, or } from 'drizzle-orm'; 
import { db } from '../db'; 
import { customers, products, contracts } from '../schema.js';
import { escapeMarkdown } from '../utils/telegram.js';
import { calculateRentalDays, calculateTotalFee } from '../utils/calculator.js';

// مدیریت وضعیت‌های موقت ادمین در محیط سرورلس
const states = new Map();

export async function setAdminState(chatId, state, data = {}) {
  states.set(chatId, { state, data, updatedAt: Date.now() });
}

export async function getAdminState(chatId) {
  return states.get(chatId) || { state: 'IDLE', data: {} };
}

export async function clearAdminState(chatId) {
  states.delete(chatId);
}

export const WIZARD_STATES = {
  IDLE: 'IDLE',
  CONTRACT_WAITING_FOR_CUSTOMER: 'CONTRACT_WAITING_FOR_CUSTOMER',
  CONTRACT_WAITING_FOR_PRODUCT: 'CONTRACT_WAITING_FOR_PRODUCT',
  CONTRACT_WAITING_FOR_PRICE: 'CONTRACT_WAITING_FOR_PRICE',
  CONTRACT_WAITING_FOR_ITEMS: 'CONTRACT_WAITING_FOR_ITEMS',
  CONTRACT_WAITING_FOR_PHOTO: 'CONTRACT_WAITING_FOR_PHOTO',
  SEARCH_PRODUCT_WAITING: 'SEARCH_PRODUCT_WAITING',
  SEARCH_CUSTOMER_WAITING: 'SEARCH_CUSTOMER_WAITING',
  RETURN_WAITING_FOR_PRODUCT: 'RETURN_WAITING_FOR_PRODUCT',
  RETURN_CONFIRMATION_WAITING: 'RETURN_CONFIRMATION_WAITING',
  REPORT_INVENTORY_WAITING: 'REPORT_INVENTORY_WAITING'
};

/**
 * پردازشگر گام‌به‌گام و سرتاسری ربات با اتصال به دیتابیس Drizzle
 */
export async function handleWizardStep(chatId, text, messageObj) {
  const { state, data } = await getAdminState(chatId);
  const cleanText = text ? text.trim() : '';

  switch (state) {
    
    // ==========================================
    // گام اول قرارداد: بررسی مشتری و وضعیت بلک‌لیست
    // ==========================================
    case WIZARD_STATES.CONTRACT_WAITING_FOR_CUSTOMER: {
      const foundCustomers = await db.select().from(customers).where(
        or(
          eq(customers.nationalId, cleanText),
          like(customers.lastName, `%${cleanText}%`)
        )
      );

      if (foundCustomers.length === 0) {
        return {
          nextState: WIZARD_STATES.CONTRACT_WAITING_FOR_CUSTOMER,
          response: "❌ مشتری با این مشخصات یافت نشد‌.\nلطفاً کدملی را مجدد ارسال کنید یا دکمه انصراف را بزنید:",
          updatedData: data
        };
      }

      const customer = foundCustomers[0];

      if (customer.status === 'blacklisted') {
        return {
          nextState: WIZARD_STATES.IDLE,
          response: `🚫 ALERT! این مشتری در بلک‌لیست قرار دارد!\n\n🔴 علت: ${customer.whystatusisblacklisted || 'ذکر نشده'}\n\nثبت قرارداد برای این شخص مجاز نیست‌. سیستم ریست شد‌.`,
          updatedData: {}
        };
      }

      return {
        nextState: WIZARD_STATES.CONTRACT_WAITING_FOR_PRODUCT,
        response: `✅ مشتری تایید شد: ${customer.firstName} ${customer.lastName}\n\nاکنون آیدی ۳ یا ۴ رقمی محصول مورد نظر را وارد کنید:`,
        updatedData: { ...data, customerNationalId: customer.nationalId }
      };
    }

    // ==========================================
    // گام دوم قرارداد: بررسی کالا و وضعیت موجودی انبار
    // ==========================================
    case WIZARD_STATES.CONTRACT_WAITING_FOR_PRODUCT: {
      const productId = parseInt(cleanText, 10);
      if (isNaN(productId)) {
        return {
          nextState: WIZARD_STATES.CONTRACT_WAITING_FOR_PRODUCT,
          response: "⚠️ لطفاً فقط آیدی عددی محصول را وارد کنید:",
          updatedData: data
        };
      }

      const foundProducts = await db.select().from(products).where(eq(products.id, productId));

      if (foundProducts.length === 0) {
        return {
          nextState: WIZARD_STATES.CONTRACT_WAITING_FOR_PRODUCT,
          response: `❌ محصولی با آیدی ${productId} در انبار یافت نشد‌. مجدداً تلاش کنید:`,
          updatedData: data
        };
      }

      const product = foundProducts[0];

      if (product.status !== 'in_shop') {
        let statusText = 'نامشخص';
        if (product.status === 'with_customer') statusText = 'دست مشتری';
        if (product.status === 'damaged') statusText = 'خراب/نیازمند تعمیر';
        if (product.status === 'stolen') statusText = 'سرقت شده';

        return {
          nextState: WIZARD_STATES.CONTRACT_WAITING_FOR_PRODUCT,
          response: `⚠️ کالا موجود نیست! وضعیت فعلی کالا: [${statusText}]\nلطفاً آیدی یک کالای موجود (In Shop) را وارد کنید:`,
          updatedData: data
        };
      }

      const currentProducts = data.productIds ? [...data.productIds, product.id] : [product.id];
      const currentPrice = data.baseDailyPrice ? data.baseDailyPrice + product.dailyRentalPrice : product.dailyRentalPrice;

      return {
        nextState: WIZARD_STATES.CONTRACT_WAITING_FOR_PRICE,
        response: `🛒 محصول اضافه شد: ${product.brand} ${product.model} (${product.name})\n\nجمع اجاره روزانه پایه تا این لحظه: ${currentPrice} تومان\n\nحالا قیمت نهایی توافق شده روزانه (فاکتور) را به عدد وارد کنید:`,
        updatedData: { ...data, productIds: currentProducts, baseDailyPrice: currentPrice }
      };
    }

    // ==========================================
    // گام سوم قرارداد: ثبت قیمت توافقی نهایی فاکتور
    // ==========================================
    case WIZARD_STATES.CONTRACT_WAITING_FOR_PRICE: {
      const finalPrice = parseInt(cleanText, 10);
      if (isNaN(finalPrice)) {
        return {
          nextState: WIZARD_STATES.CONTRACT_WAITING_FOR_PRICE,
          response: "⚠️ لطفاً مبلغ توافقی روزانه را به صورت عددی (به تومان) وارد کنید:",
          updatedData: data
        };
      }

      return {
        nextState: WIZARD_STATES.CONTRACT_WAITING_FOR_ITEMS,
        response: `💰 قیمت روزانه فاکتور ثبت شد: ${finalPrice} تومان\n\nلطفاً اقلام همراه کالا را بنویسید (مانند: ۲ عدد باتری، کیف، کابل HDMI) یا در صورت عدم وجود، کلمه "ندارد" را بفرستید:`,
        updatedData: { ...data, appliedDiscountOrAdjustedPrice: finalPrice }
      };
    }

    // ==========================================
    // گام چهارم قرارداد: ثبت اقلام همراه
    // ==========================================
    case WIZARD_STATES.CONTRACT_WAITING_FOR_ITEMS: {
      return {
        nextState: WIZARD_STATES.CONTRACT_WAITING_FOR_PHOTO,
        response: "📸 عالی، حالا لطفاً تصویر فرم قرارداد امضا شده یا رسید دریافتی از مشتری را ارسال کنید (به صورت Photo بفرستید، نه فایل):",
        updatedData: { ...data, accompaniedItems: cleanText }
      };
    }

    // ==========================================
    // گام پنجم قرارداد: دریافت عکس و ذخیره قطعی قرارداد
    // ==========================================
    case WIZARD_STATES.CONTRACT_WAITING_FOR_PHOTO: {
      if (!messageObj.photo || messageObj.photo.length === 0) {
        return {
          nextState: WIZARD_STATES.CONTRACT_WAITING_FOR_PHOTO,
          response: "⚠️ پیام ارسالی حاوی تصویر نیست! لطفاً عکس قرارداد فیزیکی را بفرستید:",
          updatedData: data
        };
      }

      const photoId = messageObj.photo[messageObj.photo.length - 1].file_id;
      const now = new Date();
      const startDate = now.toISOString().split('T')[0]; 
      const startTime = now.toTimeString().split(' ')[0].substring(0, 5); 

      const productIdsString = data.productIds.join(',');

      // درج در جدول قراردادها
      await db.insert(contracts).values({
        customerNationalId: data.customerNationalId,
        productIds: productIdsString,
        contractPhotoId: photoId,
        startDate: startDate,
        startTime: startTime,
        baseDailyPrice: data.baseDailyPrice,
        appliedDiscountOrAdjustedPrice: data.appliedDiscountOrAdjustedPrice,
        accompaniedItems: data.accompaniedItems,
        status: 'active'
      });

      // به‌روزرسانی وضعیت محصولات در لایه کد
      for (const id of data.productIds) {
        await db.update(products)
          .set({ status: 'with_customer' })
          .where(eq(products.id, id));
      }

      const successMessage = 
        `🎉 قرارداد با موفقیت در دیتابیس ثبت شد!\n\n` +
        `📝 شماره کدملی مشتری: ${data.customerNationalId}\n` +
        `📦 کدهای کالا: ${productIdsString}\n` +
        `📅 تاریخ شروع: ${startDate} ساعت ${startTime}\n` +
        `💵 حق‌الاجاره توافقی: ${data.appliedDiscountOrAdjustedPrice} تومان (روزانه)\n` +
        `💼 اقلام همراه: ${data.accompaniedItems}\n\n` +
        `وضعیت انبار برای این کالاها به "دست مشتری" تغییر یافت.`;

      return {
        nextState: WIZARD_STATES.IDLE,
        response: successMessage,
        updatedData: {}
      };
    }

    // ==========================================
    // گام اول بازگشت: یافتن قرارداد فعال بر اساس کد کالا
    // ==========================================
    case WIZARD_STATES.RETURN_WAITING_FOR_PRODUCT: {
      const productId = parseInt(cleanText, 10);
      if (isNaN(productId)) {
        return {
          nextState: WIZARD_STATES.RETURN_WAITING_FOR_PRODUCT,
          response: "⚠️ لطفاً فقط آیدی عددی محصول را وارد کنید:",
          updatedData: data
        };
      }

      const foundProducts = await db.select().from(products).where(eq(products.id, productId));
      if (foundProducts.length === 0) {
        return {
          nextState: WIZARD_STATES.RETURN_WAITING_FOR_PRODUCT,
          response: `❌ محصولی با آیدی ${productId} یافت نشد‌. مجدداً تلاش کنید:`,
          updatedData: data
        };
      }

      const product = foundProducts[0];

      if (product.status !== 'with_customer') {
        return {
          nextState: WIZARD_STATES.IDLE,
          response: `⚠️ این کالا در وضعیت "دست مشتری" نیست! وضعیت فعلی: [${product.status}]\nعملیات لغو شد.`,
          updatedData: {}
        };
      }

      const activeContracts = await db.select().from(contracts).where(eq(contracts.status, 'active'));
      const contract = activeContracts.find(c => {
        const ids = c.productIds.split(',');
        return ids.includes(String(productId));
      });

      if (!contract) {
        return {
          nextState: WIZARD_STATES.IDLE,
          response: "❌ خطای منطقی: قرارداد فعالی برای این کالا پیدا نشده است. وضعیت انبار نیاز به بررسی دستی دارد.",
          updatedData: {}
        };
      }

      const now = new Date();
      const endDate = now.toISOString().split('T')[0];
      const endTime = now.toTimeString().split(' ')[0].substring(0, 5);

      const rentalDays = calculateRentalDays(contract.startDate, contract.startTime, endDate, endTime);
      const totalFee = calculateTotalFee(contract.appliedDiscountOrAdjustedPrice, rentalDays);

      const invoiceData = {
        contractId: contract.id,
        productIds: contract.productIds,
        targetProductId: productId,
        startDate: contract.startDate,
        startTime: contract.startTime,
        endDate: endDate,
        endTime: endTime,
        rentalDays: rentalDays,
        totalFee: totalFee
      };

      const invoiceMessage = 
        `📊 پیش‌فاکتور تسویه حساب هوشمند:\n\n` +
        `📅 تاریخ تحویل: ${contract.startDate} ساعت ${contract.startTime}\n` +
        `📅 تاریخ بازگشت: ${endDate} ساعت ${endTime}\n` +
        `⏱ کل مدت زمان مشمول کرایه: ${rentalDays} روز\n` +
        `💸 نرخ توافقی روزانه: ${contract.appliedDiscountOrAdjustedPrice} تومان\n` +
        `💰 مبلغ کل قابل پرداخت: ${totalFee} تومان\n\n` +
        `⚠️ آیا تسویه مالی انجام شد و کالا به انبار بازگشت؟\n` +
        `کلمه "بله" را بفرستید تا تغییرات ذخیره شوند (هر کلمه‌ی دیگری فرآیند را لغو می‌کند):`;

      return {
        nextState: WIZARD_STATES.RETURN_CONFIRMATION_WAITING,
        response: invoiceMessage,
        updatedData: invoiceData
      };
    }

    // ==========================================
    // گام دوم بازگشت: تایید تسویه و اعمال تغییرات دیتابیس
    // ==========================================
    case WIZARD_STATES.RETURN_CONFIRMATION_WAITING: {
      if (cleanText !== 'بله') {
        return {
          nextState: WIZARD_STATES.IDLE,
          response: "❌ تسویه حساب توسط ادمین لغو شد. هیچ تغییری در دیتابیس ثبت نگردید.",
          updatedData: {}
        };
      }

      await db.update(contracts)
        .set({
          status: 'closed',
          endDate: data.endDate,
          endTime: data.endTime
        })
        .where(eq(contracts.id, data.contractId));

      const allProductIds = data.productIds.split(',');
      for (const id of allProductIds) {
        await db.update(products)
          .set({ status: 'in_shop' })
          .where(eq(products.id, parseInt(id, 10)));
      }

      return {
        nextState: WIZARD_STATES.IDLE,
        response: `✅ تسویه حساب با موفقیت انجام شد!\n\n💳 مبلغ ${data.totalFee} تومان دریافت شد.\n📦 وضعیت کالاهای قرارداد [${data.productIds}] به "موجود در انبار" تغییر یافت.\n📁 پرونده قرارداد #${data.contractId} بسته شد.`,
        updatedData: {}
      };
    }

    // ==========================================
    // ماژول جستجوی محصول (Multi-Mode Search)
    // ==========================================
    case WIZARD_STATES.SEARCH_PRODUCT_WAITING: {
      const searchId = parseInt(cleanText, 10);
      
      const results = await db.select().from(products).where(
        or(
          !isNaN(searchId) ? eq(products.id, searchId) : undefined,
          like(products.name, `%${cleanText}%`),
          like(products.brand, `%${cleanText}%`),
          like(products.model, `%${cleanText}%`)
        )
      );

      if (results.length === 0) {
        return {
          nextState: WIZARD_STATES.IDLE,
          response: `🔍 نتیجه‌ای برای جستجوی "${cleanText}" یافت نشد‌.`
        };
      }

      let responseText = `🔎 نتایج جستجوی کالا (${results.length} مورد):\n\n`;
      results.forEach(p => {
        let statusEmoji = p.status === 'in_shop' ? '🟢 موجود' : '🔴 دست مشتری';
        if (p.status === 'damaged') statusEmoji = '🟡 خراب';
        if (p.status === 'stolen') statusEmoji = '🚨 سرقت شده';
        responseText += `🆔 کد: ${p.id} | ${p.brand} ${p.model}\nنام: ${p.name}\nوضعیت: ${statusEmoji}\n💰 قیمت روزانه: ${p.dailyRentalPrice} تومان\n\n`;
      });

      return {
        nextState: WIZARD_STATES.IDLE,
        response: responseText
      };
    }

    // ==========================================
    // ماژول جستجوی مشتری
    // ==========================================
    case WIZARD_STATES.SEARCH_CUSTOMER_WAITING: {
      const results = await db.select().from(customers).where(
        or(
          eq(customers.nationalId, cleanText),
          like(customers.firstName, `%${cleanText}%`),
          like(customers.lastName, `%${cleanText}%`)
        )
      );

      if (results.length === 0) {
        return {
          nextState: WIZARD_STATES.IDLE,
          response: `🔍 مشتری با مشخصات "${cleanText}" یافت نشد‌.`
        };
      }

      let responseText = `🔎 نتایج جستجوی مشتری (${results.length} مورد):\n\n`;
      results.forEach(c => {
        let statusEmoji = c.status === 'white' ? '🟢 سفید (مجاز)' : '🔴 بلک‌لیست';
        responseText += `👤 نام: ${c.firstName} ${c.lastName}\n🆔 کدملی: ${c.nationalId}\n📞 تلفن: ${c.phoneNumbers || 'ثبت نشده'}\n📊 وضعیت اعتباری: ${statusEmoji}\n`;
        if (c.status === 'blacklisted') {
          responseText += `📝 علت بلک‌لیست: ${c.whystatusisblacklisted || 'ذکر نشده'}\n`;
        }
        responseText += `\n`;
      });

      return {
        nextState: WIZARD_STATES.IDLE,
        response: responseText
      };
    }

    // ==========================================
    // ماژول گزارش‌گیری وضعیت انبار
    // ==========================================
    case WIZARD_STATES.REPORT_INVENTORY_WAITING: {
      let statusFilter = null;
      if (cleanText === 'موجود') statusFilter = 'in_shop';
      if (cleanText === 'مشتری') statusFilter = 'with_customer';
      if (cleanText === 'خراب') statusFilter = 'damaged';

      let query = db.select().from(products);
      if (statusFilter) {
        query = query.where(eq(products.status, statusFilter));
      }
      const results = await query;

      if (results.length === 0) {
        return {
          nextState: WIZARD_STATES.IDLE,
          response: `📊 هیچ کالایی با وضعیت مورد نظر در انبار یافت نشد.`
        };
      }

      let responseText = `📊 گزارش وضعیت انبار (${cleanText}):\n\n`;
      results.slice(0, 20).forEach(p => {
        let statusText = p.status === 'in_shop' ? '🟢 موجود' : '🔴 دست مشتری';
        if (p.status === 'damaged') statusText = '🟡 خراب';
        responseText += `• 🆔 ${p.id} | ${p.brand} ${p.model} [${statusText}]\n`;
      });

      if (results.length > 20) {
        responseText += `\n... و ${results.length - 20} کالای دیگر.`;
      }

      return {
        nextState: WIZARD_STATES.IDLE,
        response: responseText
      };
    }

    default:
      return null;
  }
}