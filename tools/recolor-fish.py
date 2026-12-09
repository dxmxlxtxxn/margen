# Pasa el pescado del isologo de rojo a azul (mantiene luz y saturación; blancos y oscuros quedan igual).
import re, sys, colorsys
src, dst = sys.argv[1], sys.argv[2]
s = open(src).read()
def blue(m):
    h = m.group(1)
    r, g, b = (int(h[i:i+2], 16) / 255 for i in (0, 2, 4))
    hh, l, sat = colorsys.rgb_to_hls(r, g, b)
    if sat < 0.25 or (hh > 0.08 and hh < 0.92):  # no es rojo/rosado
        return m.group(0)
    r, g, b = colorsys.hls_to_rgb(0.595, l * 0.92, min(1, sat * 0.95))
    return '#%02x%02x%02x' % (round(r * 255), round(g * 255), round(b * 255))
s = re.sub(r'#([0-9a-fA-F]{6})\b', blue, s)
open(dst, 'w').write(s)
