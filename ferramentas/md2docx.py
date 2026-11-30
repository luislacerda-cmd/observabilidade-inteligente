import sys, re
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
src, dst = sys.argv[1], sys.argv[2]
doc = Document()
for s in doc.sections:
    s.top_margin = s.bottom_margin = Cm(2.5); s.left_margin = Cm(3); s.right_margin = Cm(2)
st = doc.styles['Normal']; st.font.name = 'Arial'; st.font.size = Pt(12)
st.paragraph_format.line_spacing = 1.5; st.paragraph_format.space_after = Pt(6)
for h, sz in (('Heading 1', 14), ('Heading 2', 13)):
    doc.styles[h].font.name = 'Arial'; doc.styles[h].font.size = Pt(sz); doc.styles[h].font.color.rgb = RGBColor(0x1f, 0x3a, 0x5f)

def runs(p, text):
    for part in re.split(r'(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)', text):
        if not part: continue
        if part.startswith('**'): p.add_run(part[2:-2]).bold = True
        elif part.startswith('`'): r = p.add_run(part[1:-1]); r.font.name = 'Consolas'; r.font.size = Pt(11)
        elif part.startswith('*'): p.add_run(part[1:-1]).italic = True
        else: p.add_run(part)

lines = open(src, encoding='utf-8').read().splitlines()
for ln in lines:
    if not ln.strip(): continue
    if ln.startswith('# '):
        p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = p.add_run(ln[2:]); r.bold = True; r.font.size = Pt(15)
    elif ln.startswith('## '):
        doc.add_heading(ln[3:], level=1)
    elif ln.startswith('- '):
        runs(doc.add_paragraph(style='List Bullet'), ln[2:])
    elif re.match(r'^\d+\. ', ln):
        runs(doc.add_paragraph(style='List Number'), re.sub(r'^\d+\. ', '', ln))
    else:
        p = doc.add_paragraph(); runs(p, ln)
        if ln.startswith('**Aluno') or ln.startswith('**Disciplina') or ln.startswith('**Repositório'):
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        else:
            p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
doc.save(dst)
print('ok', dst)
