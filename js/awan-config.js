/* إعدادات منصة أوان
   وضع المعاينة يعمل تلقائيا عندما يكون supabaseUrl فارغا.
   للتشغيل الحقيقي: ضع رابط مشروع Supabase ومفتاحه العام (anon / publishable) هنا فقط.
   لا تضع هنا أي مفتاح سري (service_role). */
window.AWAN_CONFIG = {
  siteUrl: 'https://awan.com.sa',
  supabaseUrl: 'https://demouksfoxvbvtknorll.supabase.co',
  supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRlbW91a3Nmb3h2YnZ0a25vcmxsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczMzQzNzgsImV4cCI6MjExMjkxMDM3OH0.aEtxvKCHGFJG6rIh6990Gyv1cp_--ZiwVMt_uwF7zmU',
  /* اجعلها true لتشغيل وضع المعاينة حتى مع وجود المفاتيح */
  forceDemo: false,
  /* خوادم الربط للفصول المباشرة.
     STUN يكفي عندما تسمح الشبكتان بالاتصال المباشر.
     TURN ينقل الصوت والصورة عندما تمنع الشبكة ذلك (شبكات الجوال وبعض شبكات الشركات).
     الخادم أدناه مجاني وعام للتجربة فقط، وللإطلاق استبدله بحساب TURN خاص (مثل Metered أو Cloudflare). */
  iceServers: [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:openrelay.metered.ca:80'] },
    { urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443', 'turn:openrelay.metered.ca:443?transport=tcp'], username: 'openrelayproject', credential: 'openrelayproject' }
  ],
  /* خادم TURN بالمصادقة المؤقتة (يولّد المتصفح بيانات دخول صالحة 24 ساعة من السر العام الذي ينشره Metered).
     عند إنشاء حساب TURN خاص ضع بياناته في iceServers أعلاه واحذف هذا السطر أو اجعله null. */
  turnStatic: { host: 'staticauth.openrelay.metered.ca', secret: 'openrelayprojectsecret' },
  whatsapp: '966566306888',
  email: 'info@awan.com.sa',
  phone: '+966112366888',
  /* معرف Google Analytics 4 اختياري، مثل G-XXXXXXX */
  ga4: ''
};
