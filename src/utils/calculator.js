/**
 * محاسبه تعداد روزهای مشمول اجاره بر اساس چرخه ۲۴ ساعته و ۴ ساعت ارفاق
 * @param {string} startDate - تاریخ شروع (YYYY-MM-DD)
 * @param {string} startTime - ساعت شروع (HH:MM)
 * @param {string} endDate - تاریخ پایان (YYYY-MM-DD)
 * @param {string} endTime - ساعت پایان (HH:MM)
 * @returns {number} تعداد روزهای نهایی برای فاکتور
 */
export function calculateRentalDays(startDate, startTime, endDate, endTime) {
  // ۱. تبدیل رشته‌های تاریخ و ساعت به زمان واقعی سیستم (Date Objects)
  const start = new Date(`${startDate}T${startTime}:00`);
  const end = new Date(`${endDate}T${endTime}:00`);

  // محاسبه اختلاف زمان کل به میلی‌ثانیه
  const diffInMs = end - start;

  // اگر زمان برگشت قبل از زمان تحویل باشد (خطای ورودی ادمین)
  if (diffInMs <= 0) {
    return 1; 
  }

  // ۲. تبدیل کل اختلاف زمان به ساعت
  const totalHours = diffInMs / (1000 * 60 * 60);

  // ۳. به دست آوردن تعداد روزهای کامل و ساعات باقی‌مانده
  const fullDays = Math.floor(totalHours / 24);
  const remainingHours = totalHours % 24;

  let finalDays = fullDays;

  // ۴. اعمال منطق ارفاق ۴ ساعته
  // اگر مابقی ساعات حتی ۱ دقیقه هم از ۴ ساعت بیشتر شود، یک روز کامل اضافه می‌شود
  if (remainingHours > 4) {
    finalDays += 1;
  }

  // ۵. قانون حداقل کرایه: اگر کل زمان زیر ۲۴ ساعت باشد ولی مابقی آن زیر ۴ ساعت (مثلاً کلاً ۳ ساعت کارکرد)،
  // طبق قانون حداقل کرایه، باید ۱ روز کامل حساب شود.
  if (finalDays === 0) {
    finalDays = 1;
  }

  return finalDays;
}

/**
 * محاسبه هزینه کل قرارداد بر اساس قیمت روزانه توافقی
 * @param {number} dailyPrice - قیمت اجاره روزانه محصولات (یا قیمت نهایی توافق شده)
 * @param {number} totalDays - تعداد روزهای محاسبه شده
 * @returns {number} مبلغ کل فاکتور سیستم
 */
export function calculateTotalFee(dailyPrice, totalDays) {
  return dailyPrice * totalDays;
}