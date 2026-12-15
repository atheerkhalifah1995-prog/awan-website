#!/usr/bin/env python3
"""Build supabase/seed_courses.sql from js/courses.js. Usage: seed_sql.py <courses.js> <out.sql>"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import inject
courses, _ = inject.load_courses(sys.argv[1])
q = lambda s: "'" + str(s).replace("'", "''") + "'"
rows = [f"({q(c['code'])},{q(c['title'])},{q(c['desc'])},{q(json.dumps(c['topics'], ensure_ascii=False))}::jsonb,{q(c['code'].split('-')[0])},{c['price']},'published','hybrid')"
        for c in courses.values()]
sql = ("-- دورات أوان (" + str(len(rows)) + " دورة). آمن لإعادة التشغيل: لا يغيّر دورة عدّلتها من لوحة التحكم.\n"
       "insert into public.courses (code,title,summary,topics,cat,price,status,mode) values\n" + ",\n".join(rows) +
       "\non conflict (code) do nothing;\n")
open(sys.argv[2], 'w').write(sql)
print(len(rows), 'courses')
