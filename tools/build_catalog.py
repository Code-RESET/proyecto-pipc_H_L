import re, json, sys
src, out = sys.argv[1], sys.argv[2]
lines = open(src, encoding='utf-8').read().split('\n')
start = next(i for i,l in enumerate(lines) if l.startswith('## Apéndice A'))
end = next(i for i,l in enumerate(lines) if l.startswith('## Apéndice B'))
endc = next(i for i,l in enumerate(lines) if l.startswith('## Apéndice C'))
secs=[]; cur=None
for l in lines[start:end]:
    m=re.match(r'^### (S\d\d) · (.+)$', l)
    if m:
        cur={'id':m.group(1),'titulo':m.group(2).strip(),'items':[]}; secs.append(cur); continue
    m=re.match(r'^- `(S\d\d\.\d\d)` (.+)$', l)
    if m:
        assert cur and m.group(1).startswith(cur['id']+'.'), l
        cur['items'].append({'id':m.group(1),'texto':m.group(2).strip(),'notas':[],'reglaIds':[]})
notas=[re.sub(r'^- ','',l).strip() for l in lines[end+1:endc] if l.startswith('- ')]
total=sum(len(s['items']) for s in secs)
cat={'version':'2027-OOAD-COAH','fuente':'PIPC_2027_TABLA_EXCEL_actualizado_1.xlsx (Apéndice A de la especificación v1.0)',
     'totalSecciones':len(secs),'totalPuntos':total,'notasGeneralesOOAD':notas,'secciones':secs}
json.dump(cat, open(out,'w',encoding='utf-8'), ensure_ascii=False, indent=2)
print(len(secs), total, len(notas))
ids=[i['id'] for s in secs for i in s['items']]; print('dup', len(ids)-len(set(ids)))
