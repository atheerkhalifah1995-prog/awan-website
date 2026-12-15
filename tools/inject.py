#!/usr/bin/env python3
"""Awan platform: add SEO tags and the platform boot script to public pages.

Usage:  python3 inject.py <pages_dir> [<courses.js>] [--site https://awan.com.sa]

Idempotent: everything it adds sits between <!--awan:seo--> ... <!--/awan:seo-->
(before </head>) and <!--awan:boot--> ... <!--/awan:boot--> (before </body>).
Run it again after regenerating any page; old blocks are replaced, not doubled.
Skips the platform pages (login, account, learn, live, admin, certificate).
"""
import html
import json
import os
import re
import subprocess
import sys

SITE = 'https://awan.com.sa'
ORG_NAME = 'شركة أوان للتدريب والاستشارات المحدودة'
BRAND = 'أوان للتدريب والاستشارات'
SKIP = {'login.html', 'account.html', 'learn.html', 'live.html', 'admin.html', 'certificate.html'}

ORG = {
    '@type': 'EducationalOrganization',
    '@id': SITE + '/#org',
    'name': ORG_NAME,
    'alternateName': ['Awan Training & Consulting', 'أوان للتدريب'],
    'url': SITE + '/',
    'logo': SITE + '/images/logo-white.png',
    'email': 'info@awan.com.sa',
    'telephone': ['+966112366888', '+966112364888'],
    'foundingDate': '2018',
    'address': {
        '@type': 'PostalAddress',
        'streetAddress': '4180 طريق الأمير محمد بن سلمان، حي الربيع، الدور الأول، مكتب 4',
        'addressLocality': 'الرياض',
        'postalCode': '13316',
        'addressCountry': 'SA',
    },
    'areaServed': 'SA',
    'sameAs': [
        'https://www.linkedin.com/company/awan-training',
        'https://www.instagram.com/awan_tc',
        'https://x.com/awan_tc',
    ],
    'contactPoint': [{
        '@type': 'ContactPoint', 'contactType': 'customer service',
        'telephone': '+966566306888', 'availableLanguage': ['ar', 'en'],
    }],
}


def load_courses(path):
    if not path or not os.path.exists(path):
        return {}, {}
    js = ("global.window={};require(%s);"
          "process.stdout.write(JSON.stringify({c:window.AWAN_COURSES,k:window.AWAN_CATS,p:window.AWAN_PRICE}))"
          % json.dumps(os.path.abspath(path)))
    data = json.loads(subprocess.check_output(['node', '-e', js]))
    cats = {k['c']: k for k in data['k']}
    courses = {}
    for row in data['c']:
        code, title, desc, topics = row[0], row[1], row[2], row[3]
        courses[code.upper()] = {'code': code, 'title': title, 'desc': desc, 'topics': topics,
                                 'cat': cats.get(code.split('-')[0], {}), 'price': data.get('p') or 500}
    return courses, cats


def text(s):
    return html.unescape(re.sub(r'<[^>]+>', '', s or '')).strip()


def first(pattern, s):
    m = re.search(pattern, s, re.S | re.I)
    return m.group(1) if m else ''


def ld(obj):
    return '<script type="application/ld+json">' + json.dumps(obj, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/') + '</script>'


def esc(s):
    return html.escape(s or '', quote=True)


def build(name, src, courses):
    title = text(first(r'<title>(.*?)</title>', src))
    desc = html.unescape(first(r'<meta\s+name="description"\s+content="([^"]*)"', src))
    h1 = text(first(r'<h1[^>]*>(.*?)</h1>', src))
    img = (first(r'(images/course/[a-z0-9-]+\.(?:jpg|jpeg|png|webp))', src)
           or first(r'(images/cat/[a-z0-9-]+\.(?:jpg|jpeg|png|webp))', src)
           or first(r'(images/course-[a-z0-9-]+\.(?:jpg|jpeg|png|webp))', src)
           or first(r'(images/(?:about-saudi|band)\.jpg)', src)
           or 'images/band.jpg')
    url = SITE + '/' + ('' if name == 'index.html' else name)
    graph = []
    m = re.match(r'course-([a-z0-9-]+)\.html$', name)
    c = courses.get(m.group(1).upper()) if m else None
    if c:
        desc = desc or c['desc']
        h1 = c['title']
    if not desc:
        desc = h1 + ' - ' + BRAND + ' في الرياض.' if h1 else 'دورات تدريبية واستشارات في الرياض، المملكة العربية السعودية.'
    og_type = 'website'

    if name == 'index.html':
        graph = [ORG, {'@type': 'WebSite', '@id': SITE + '/#site', 'url': SITE + '/', 'name': BRAND,
                       'inLanguage': 'ar', 'publisher': {'@id': SITE + '/#org'}}]
    elif name == 'about.html':
        graph = [ORG, {'@type': 'AboutPage', 'url': url, 'name': title, 'inLanguage': 'ar',
                       'about': {'@id': SITE + '/#org'}}]
    elif name == 'programs.html':
        items = [{'@type': 'ListItem', 'position': i + 1,
                  'url': SITE + '/course-' + k.lower() + '.html', 'name': v['title']}
                 for i, (k, v) in enumerate(sorted(courses.items()))]
        graph = [{'@type': 'CollectionPage', 'url': url, 'name': title, 'inLanguage': 'ar',
                  'isPartOf': {'@id': SITE + '/#site'},
                  'mainEntity': {'@type': 'ItemList', 'numberOfItems': len(items), 'itemListElement': items}}]
    elif m:
        og_type = 'article'
        course = {'@type': 'Course', 'name': h1 or title, 'description': desc, 'url': url,
                  'inLanguage': 'ar',
                  'provider': {'@type': 'EducationalOrganization', 'name': ORG_NAME, 'sameAs': SITE + '/'},
                  'offers': {'@type': 'Offer', 'category': 'Paid', 'price': str(c['price'] if c else 500),
                             'priceCurrency': 'SAR', 'availability': 'https://schema.org/InStock', 'url': url}}
        if c:
            course['courseCode'] = c['code']
            if c['topics']:
                course['teaches'] = c['topics']
            if c['cat'].get('n'):
                course['about'] = c['cat']['n']
        if img:
            course['image'] = SITE + '/' + img
        crumbs = [{'@type': 'ListItem', 'position': 1, 'name': 'الرئيسية', 'item': SITE + '/'},
                  {'@type': 'ListItem', 'position': 2, 'name': 'البرامج التدريبية', 'item': SITE + '/programs.html'},
                  {'@type': 'ListItem', 'position': 3, 'name': h1 or title, 'item': url}]
        graph = [course, {'@type': 'BreadcrumbList', 'itemListElement': crumbs}]
    else:
        graph = [{'@type': 'WebPage', 'url': url, 'name': title, 'inLanguage': 'ar'}]

    tags = ['<!--awan:seo-->',
            '<link rel="canonical" href="%s">' % esc(url),
            '<meta name="robots" content="index,follow,max-image-preview:large">']
    if not re.search(r'<meta\s+name="description"', src, re.I):
        tags.append('<meta name="description" content="%s">' % esc(desc))
    tags += ['<meta property="og:type" content="%s">' % og_type,
             '<meta property="og:site_name" content="%s">' % esc(BRAND),
             '<meta property="og:locale" content="ar_SA">',
             '<meta property="og:title" content="%s">' % esc(title),
             '<meta property="og:description" content="%s">' % esc(desc),
             '<meta property="og:url" content="%s">' % esc(url)]
    if img:
        tags.append('<meta property="og:image" content="%s">' % esc(SITE + '/' + img))
    tags += ['<meta name="twitter:card" content="summary_large_image">',
             '<meta name="twitter:site" content="@awan_tc">',
             '<link rel="alternate" type="text/plain" title="llms.txt" href="llms.txt">',
             ld({'@context': 'https://schema.org', '@graph': graph}),
             '<!--/awan:seo-->']
    return '\n'.join(tags)


BOOT = ('<!--awan:boot--><script src="js/awan-config.js" defer></script>'
        '<script src="js/awan-core.js" defer></script>'
        '<script src="js/awan-boot.js" defer></script><!--/awan:boot-->')


def inject(src, name, courses):
    src = re.sub(r'\n?<!--awan:seo-->.*?<!--/awan:seo-->', '', src, flags=re.S)
    src = re.sub(r'<!--awan:boot-->.*?<!--/awan:boot-->', '', src, flags=re.S)
    seo = build(name, src, courses)
    i = src.lower().rfind('</head>')
    if i < 0:
        raise ValueError('no </head> in ' + name)
    src = src[:i] + seo + '\n' + src[i:]
    j = src.lower().rfind('</body>')
    if j < 0:
        raise ValueError('no </body> in ' + name)
    return src[:j] + BOOT + '\n' + src[j:]


def main():
    global SITE
    args = [a for a in sys.argv[1:]]
    if '--site' in args:
        k = args.index('--site'); SITE = args[k + 1].rstrip('/'); del args[k:k + 2]
        ORG['@id'] = SITE + '/#org'; ORG['url'] = SITE + '/'; ORG['logo'] = SITE + '/images/logo-white.png'
    pages = args[0]
    courses, _ = load_courses(args[1] if len(args) > 1 else os.path.join(pages, 'js', 'courses.js'))
    n = 0
    for name in sorted(os.listdir(pages)):
        if not name.endswith('.html') or name in SKIP:
            continue
        p = os.path.join(pages, name)
        with open(p, encoding='utf-8') as f:
            src = f.read()
        out = inject(src, name, courses)
        if out != src:
            with open(p, 'w', encoding='utf-8') as f:
                f.write(out)
            n += 1
    print('pages updated:', n, '| courses known:', len(courses))


if __name__ == '__main__':
    main()
