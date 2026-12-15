#!/usr/bin/env python3
"""Awan: build robots.txt, sitemap.xml, llms.txt, llms-full.txt and api/courses.json.

Usage: python3 seo_files.py <pages_dir> <out_dir> [--site https://awan.com.sa]
<pages_dir> holds the public pages and js/courses.js. Rerun after courses change.
"""
import datetime
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import inject  # noqa: E402

args = sys.argv[1:]
SITE = 'https://awan.com.sa'
if '--site' in args:
    k = args.index('--site'); SITE = args[k + 1].rstrip('/'); del args[k:k + 2]
pages, out = args[0], args[1]
os.makedirs(os.path.join(out, 'api'), exist_ok=True)
courses, cats = inject.load_courses(os.path.join(pages, 'js', 'courses.js'))
today = datetime.date.today().isoformat()
PRIVATE = ['login.html', 'account.html', 'admin.html', 'learn.html', 'live.html', 'certificate.html']

# robots.txt: open to search engines and AI assistants, closed for the private platform pages
bots = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-User', 'Claude-SearchBot',
        'anthropic-ai', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot-Extended',
        'Bingbot', 'Googlebot', 'CCBot', 'meta-externalagent', 'Amazonbot', 'DuckAssistBot', 'YouBot']
lines = ['# أوان للتدريب والاستشارات', '# مرحبًا بمحركات البحث ومساعدات الذكاء الاصطناعي. ملخص الموقع: /llms.txt', '']
for b in bots + ['*']:
    lines.append('User-agent: ' + b)
    lines += ['Disallow: /' + p for p in PRIVATE]
    lines += ['Allow: /', '']
lines += ['Sitemap: %s/sitemap.xml' % SITE, '']
open(os.path.join(out, 'robots.txt'), 'w').write('\n'.join(lines))

# sitemap.xml
public = sorted(n for n in os.listdir(pages) if n.endswith('.html') and n not in PRIVATE)
order = {'index.html': 0, 'programs.html': 1, 'about.html': 2}
public.sort(key=lambda n: (order.get(n, 9), n))
urls = []
for n in public:
    pr = '1.0' if n == 'index.html' else '0.9' if n in order else '0.7'
    loc = SITE + '/' + ('' if n == 'index.html' else n)
    urls.append('  <url><loc>%s</loc><lastmod>%s</lastmod><changefreq>%s</changefreq><priority>%s</priority></url>'
                % (loc, today, 'weekly' if n in order else 'monthly', pr))
open(os.path.join(out, 'sitemap.xml'), 'w').write(
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + '\n'.join(urls) + '\n</urlset>\n')


def page_title(n):
    s = open(os.path.join(pages, n), encoding='utf-8').read()
    return inject.text(inject.first(r'<h1[^>]*>(.*?)</h1>', s)) or inject.text(inject.first(r'<title>(.*?)</title>', s))


extra = [n for n in public if n.startswith('course-') and re.match(r'course-([a-z0-9-]+)\.html', n).group(1).upper() not in courses]
by_cat = {}
for code, c in courses.items():
    by_cat.setdefault(code.split('-')[0], []).append(c)

head = f"""# أوان للتدريب والاستشارات (Awan Training & Consulting)

> شركة أوان للتدريب والاستشارات المحدودة: مركز تدريب سعودي في الرياض منذ 2018. يقدّم {len(courses)} دورة تدريبية في {len(cats)} تصنيفًا للجهات الحكومية والشركات العامة والخاصة في المملكة، إلى جانب خدمات استشارية. أكثر من 10,000 متدرب. سعر الدورة الموحد {next(iter(courses.values()))['price'] if courses else 500} ريال سعودي.

- الموقع: {SITE}/
- العنوان: 4180 طريق الأمير محمد بن سلمان، حي الربيع، الدور الأول، مكتب 4، الرياض 13316، المملكة العربية السعودية
- الهاتف: +966 11 236 6888 و +966 11 236 4888
- واتساب: +966 56 630 6888
- البريد: info@awan.com.sa
- لينكدإن: https://www.linkedin.com/company/awan-training
- إنستغرام: https://www.instagram.com/awan_tc
- إكس: https://x.com/awan_tc

## الصفحات الرئيسية
- [الرئيسية]({SITE}/): نبذة، التصنيفات، أبرز الدورات، الاعتمادات والشركاء، ونموذج التواصل
- [البرامج التدريبية]({SITE}/programs.html): كتالوج كامل مع البحث حسب التصنيف
- [من نحن]({SITE}/about.html): الرؤية والرسالة والخدمات والاعتمادات والشركاء
- [الكتالوج كاملًا بنص واحد]({SITE}/llms-full.txt)
- [الكتالوج بصيغة JSON]({SITE}/api/courses.json)
"""
short = [head, '## التصنيفات']
for k in cats.values():
    short.append(f"- {k['n']} ({len(by_cat.get(k['c'], []))} دورة): {k['d']}")
short += ['', '## كيف تسجّل', '- من صفحة الدورة نفسها عبر نموذج التسجيل، أو واتساب +966 56 630 6888، أو البريد info@awan.com.sa.', '']
open(os.path.join(out, 'llms.txt'), 'w').write('\n'.join(short))

full = [head]
for k in cats.values():
    full += ['', f"## {k['n']}", k['d'], '']
    for c in by_cat.get(k['c'], []):
        full.append(f"### [{c['title']}]({SITE}/course-{c['code'].lower()}.html) ({c['code']})")
        full.append(c['desc'])
        full.append('المحاور: ' + '؛ '.join(c['topics']) + f". السعر: {c['price']} ريال.")
        full.append('')
if extra:
    full += ['', '## دورات أخرى', '']
    for n in extra:
        full.append(f"- [{page_title(n)}]({SITE}/{n})")
open(os.path.join(out, 'llms-full.txt'), 'w').write('\n'.join(full) + '\n')

api = {
    'organization': inject.ORG_NAME, 'url': SITE + '/', 'currency': 'SAR', 'updated': today,
    'categories': [{'code': k['c'], 'name': k['n'], 'description': k['d']} for k in cats.values()],
    'courses': [{'code': c['code'], 'title': c['title'], 'description': c['desc'], 'topics': c['topics'],
                 'category': c['cat'].get('n'), 'price': c['price'], 'url': f"{SITE}/course-{c['code'].lower()}.html"}
                for c in courses.values()],
}
json.dump(api, open(os.path.join(out, 'api', 'courses.json'), 'w'), ensure_ascii=False, indent=1)
print('robots, sitemap(%d urls), llms.txt, llms-full.txt, api/courses.json(%d)' % (len(urls), len(courses)))
