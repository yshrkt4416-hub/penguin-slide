#!/usr/bin/env python3
"""フォントを必要な文字だけに絞って fonts/ に置く（Google Fonts の外部読み込みをやめたため）。
文字やステージ名を増やしたら、もう一度実行してコミットする:
    pip install fonttools brotli
    python3 tools/subset-fonts.py
元のフォント（OFL）は google/fonts リポジトリから自動で取ってくる（/tmp/penguin-fonts にキャッシュ）。
入っていない文字は端末のフォントで表示される（読めなくなることはない）。
"""
import glob, os, shutil, urllib.request
from fontTools import subset

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = '/tmp/penguin-fonts'
SRC = 'https://raw.githubusercontent.com/google/fonts/main/ofl/'
FONTS = [  # (元ファイル, 出力, ファミリー, 太さ)
    ('mplusrounded1c/MPLUSRounded1c-Medium.ttf', 'mplus-500.woff2', 'M PLUS Rounded 1c', 500),
    ('mplusrounded1c/MPLUSRounded1c-ExtraBold.ttf', 'mplus-800.woff2', 'M PLUS Rounded 1c', 800),
]
# Lilita One は OFL の「予約フォント名」つきなので、手を加えずに元の TTF をそのまま置く（28KB）。
LILITA = 'lilitaone/LilitaOne-Regular.ttf'

def used_text():
    files = ['index.html', 'privacy.html', 'terms.html'] + glob.glob(os.path.join(ROOT, 'stages', '*.json')) + glob.glob(os.path.join(ROOT, 'js', '*.js'))
    text = ''
    for f in files:
        with open(os.path.join(ROOT, f), encoding='utf-8') as fh: text += fh.read()
    base = ''.join(chr(c) for c in range(0x20, 0x7f))           # ASCII
    base += ''.join(chr(c) for c in range(0x3000, 0x3100))      # 記号・ひらがな・カタカナ
    base += ''.join(chr(c) for c in range(0xff01, 0xff5f))      # 全角英数
    base += '・…「」『』（）！？〜ー★☆♥◆●'
    return ''.join(sorted(set(text + base)))

def main():
    os.makedirs(CACHE, exist_ok=True)
    text = used_text()
    css = ['/* tools/subset-fonts.py が作ったファイル。手で直さない。フォントは SIL Open Font License 1.1（fonts/OFL.txt） */']
    for src, out, fam, w in FONTS:
        local = os.path.join(CACHE, os.path.basename(src))
        if not os.path.exists(local): urllib.request.urlretrieve(SRC + src, local)
        opts = subset.Options(); opts.flavor = 'woff2'; opts.layout_features = ['*']; opts.name_IDs = ['*']; opts.notdef_outline = True
        font = subset.load_font(local, opts)
        s = subset.Subsetter(opts); s.populate(text=text); s.subset(font)
        subset.save_font(font, os.path.join(ROOT, 'fonts', out), opts)
        css.append(f'@font-face{{font-family:"{fam}";font-weight:{w};font-style:normal;font-display:swap;src:url({out}) format("woff2")}}')
        print(out, os.path.getsize(os.path.join(ROOT, 'fonts', out)), 'bytes')
    local = os.path.join(CACHE, os.path.basename(LILITA))
    if not os.path.exists(local): urllib.request.urlretrieve(SRC + LILITA, local)
    shutil.copy(local, os.path.join(ROOT, 'fonts', 'LilitaOne-Regular.ttf'))
    css.append('@font-face{font-family:"Lilita One";font-weight:400;font-style:normal;font-display:swap;src:url(LilitaOne-Regular.ttf) format("truetype")}')
    with open(os.path.join(ROOT, 'fonts', 'fonts.css'), 'w', encoding='utf-8') as fh: fh.write('\n'.join(css) + '\n')

if __name__ == '__main__':
    main()
