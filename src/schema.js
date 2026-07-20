import { sqliteTable, text, integer } from 'sdk/db';

// ==========================================
// ۱. جدول دسته‌بندی‌ها (Hierarchical Categories)
// ==========================================
export const categories = sqliteTable('categories', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  // ساختار درختی (پدر-فرزندی): به جای Foreign Key، آی‌دی دسته پدر به صورت عددی ذخیره می‌شود.
  parentId: integer('parent_id'), 
});

// ==========================================
// ۲. جدول محصولات (Products)
// ==========================================
export const products = sqliteTable('products', {
  // آی‌دی دست‌ساز ۳ یا ۴ رقمی منحصر‌به‌فرد برای سرچ سریع در مغازه
  id: integer('id').primaryKey(), 
  name: text('name').notNull(),
  brand: text('brand').notNull(),
    model: text('model').notNull(),
    color: text('color'),
  dailyRentalPrice: integer('daily_rental_price').notNull(),
  // وضعیت‌های مجاز: 'in_shop', 'with_customer', 'damaged', 'stolen'
  status: text('status').notNull().default('in_shop'),
  // نگاشت منطقی به دسته‌بندی (بدون قید سخت‌افزاری)
  categoryId: integer('category_id'),
});

// ==========================================
// ۳. جدول مشتریان (Customers)
// ==========================================
export const customers = sqliteTable('customers', {
  // شناسه اصلی مشتری کد ملی اوست که یکتا و مبنای جستجو است
  nationalId: text('national_id').primaryKey(),
  firstName: text('first_name').notNull(),
  lastName: text('last_name').notNull(),
  fatherName: text('father_name'),
  birthDate: text('birth_date'), // فرمت متنی ساده (مانند ۱۳۷۰/۰۱/۰۱)
  // ذخیره اطلاعات تماس به صورت متن ساده یا ساختار JSON متنی
  phoneNumbers: text('phone_numbers'), // نمونه: "09123456789, 09901234567"
  addresses: text('addresses'),       // نمونه: "آدرس اول | آدرس دوم"
  // وضعیت اعتباری مشتری: 'white' (سفید) یا 'blacklisted' (بلک‌لیست)
  status: text('status').notNull().default('white'),
  whystatusisblacklisted: text('whystatusisblacklisted').default(''), // توضیح دلیل بلک‌لیست شدن
});

// ==========================================
// ۴. جدول قراردادها (Contracts)
// ==========================================
export const contracts = sqliteTable('contracts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  // نگاشت به کد ملی مشتری (ارتباط منطقی)
  customerNationalId: text('customer_national_id').notNull(),
  // ذخیره لیست آی‌دی محصولات به صورت متنی (مثال: "102,1053,404") تا آرایه‌ای از محصولات را پشتیبانی کند
  productIds: text('product_ids').notNull(), 
  // آی‌دی فایل تصویر قرارداد در تلگرام برای بازیابی آسان
  contractPhotoId: text('contract_photo_id'),
  // زمان شروع و پایان قرارداد به صورت فیلدهای متنی/عددی برای محاسبات دقیق
  startDate: text('start_date').notNull(), // فرمت: YYYY-MM-DD
  startTime: text('start_time').notNull(), // فرمت: HH:MM
  endDate: text('end_date'),               // پس از بازگشت کالا پر می‌شود
  endTime: text('end_time'),               // پس از بازگشت کالا پر می‌شود
  // لیست متنی اقلام همراه (کیف، کابل و...)
  accompaniedItems: text('accompanied_items'),
  // فیلدهای مالی
  baseDailyPrice: integer('base_daily_price').notNull(), // جمع قیمت پایه محصولات
  appliedDiscountOrAdjustedPrice: integer('applied_discount_or_adjusted_price'), // قیمت نهایی توافق شده/تخفیف داده شده
  // وضعیت‌های مجاز قرارداد: 'active', 'closed', 'stolen_red_alert'
  status: text('status').notNull().default('active'),
});