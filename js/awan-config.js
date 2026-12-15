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
  /* خوادم الربط للفصول المباشرة. أضف خادم TURN عند الحاجة لشبكات الجوال المقيدة. */
  iceServers: [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }
  ],
  whatsapp: '966566306888',
  email: 'info@awan.com.sa',
  phone: '+966112366888',
  /* معرف Google Analytics 4 اختياري، مثل G-XXXXXXX */
  ga4: ''
};
