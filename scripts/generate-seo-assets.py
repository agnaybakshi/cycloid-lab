"""Rebuild committed SEO artwork. Optional development dependency: Pillow.

The profile formula mirrors src/model.ts (b - roller_radius * normal).
These figures explain nominal geometry; they are not manufacturing drawings.
"""
from pathlib import Path
from math import cos, sin, hypot, pi
from html import escape
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"
PREVIEWS = ROOT / "output" / "seo-artwork"
for directory in (PUBLIC / "diagrams", PREVIEWS):
    directory.mkdir(parents=True, exist_ok=True)

INK = "#23353b"
MUTED = "#5b737c"
TEAL = "#107e76"
MINT = "#9de5d7"
DARK = "#112228"


def font(size, bold=False):
    candidates = [
        Path("C:/Windows/Fonts/" + ("segoeuib.ttf" if bold else "segoeui.ttf")),
        Path("/usr/share/fonts/truetype/dejavu/" + ("DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf")),
    ]
    return ImageFont.truetype(str(next(path for path in candidates if path.exists())), round(size * 2))


class Canvas:
    """Emit vector primitives and a matching supersampled preview together."""
    def __init__(self, width, height, background, title, description):
        self.width, self.height = width, height
        self.image = Image.new("RGB", (width * 2, height * 2), background)
        self.draw = ImageDraw.Draw(self.image)
        self.parts = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}" role="img" aria-labelledby="title description">',
                      f'<title id="title">{escape(title)}</title><desc id="description">{escape(description)}</desc>',
                      f'<rect width="{width}" height="{height}" rx="14" fill="{background}"/>']

    def line(self, points, color=MUTED, width=1.5):
        self.parts.append(f'<polyline points="{" ".join(f"{x:.3f},{y:.3f}" for x,y in points)}" fill="none" stroke="{color}" stroke-width="{width}"/>')
        self.draw.line([(round(x*2), round(y*2)) for x,y in points], fill=color, width=max(1, round(width*2)))

    def polygon(self, points, fill, stroke=None, width=1.5):
        self.parts.append(f'<polygon points="{" ".join(f"{x:.3f},{y:.3f}" for x,y in points)}" fill="{fill}" stroke="{stroke or fill}" stroke-width="{width}" stroke-linejoin="round"/>')
        self.draw.polygon([(round(x*2),round(y*2)) for x,y in points], fill=fill)
        if stroke:
            self.draw.line([(round(x*2),round(y*2)) for x,y in points+[points[0]]], fill=stroke, width=round(width*2), joint="curve")

    def circle(self, x, y, radius, fill=None, stroke=TEAL, width=1.5):
        self.parts.append(f'<circle cx="{x:.3f}" cy="{y:.3f}" r="{radius:.3f}" fill="{fill or "none"}" stroke="{stroke}" stroke-width="{width}"/>')
        self.draw.ellipse((round((x-radius)*2),round((y-radius)*2),round((x+radius)*2),round((y+radius)*2)), fill=fill, outline=stroke, width=round(width*2))

    def text(self, x, y, value, size=20, color=INK, bold=False, anchor="start"):
        self.parts.append(f'<text x="{x}" y="{y}" text-anchor="{anchor}" font-family="Segoe UI, DejaVu Sans, Arial, sans-serif" font-size="{size}" font-weight="{700 if bold else 400}" fill="{color}">{escape(value)}</text>')
        self.draw.text((x*2,y*2), value, font=font(size,bold), fill=color, anchor={"start":"ls","middle":"ms","end":"rs"}[anchor])

    def dimension(self, x1, x2, y, label, size=19):
        self.line([(x1,y),(x2,y)], TEAL)
        self.polygon([(x1,y),(x1+8,y-4),(x1+8,y+4)],TEAL)
        self.polygon([(x2,y),(x2-8,y-4),(x2-8,y+4)],TEAL)
        self.text((x1+x2)/2,y-10,label,size,TEAL,True,"middle")

    def cross(self,x,y,color=TEAL):
        self.line([(x-6,y),(x+6,y)],color,2)
        self.line([(x,y-6),(x,y+6)],color,2)

    def save_svg(self,path):
        path.write_text("\n".join(self.parts+["</svg>"])+"\n",encoding="utf-8")

    def save_png(self,path):
        self.image.resize((self.width,self.height),Image.Resampling.LANCZOS).save(path,optimize=True)


def cycloid_points(cx, cy, radius, roller_radius, eccentricity, pins=8, count=560):
    points=[]
    for k in range(count):
        t=2*pi*k/count
        bx=radius*cos(t)-eccentricity*cos(pins*t)
        by=radius*sin(t)-eccentricity*sin(pins*t)
        ax=radius*cos(t)-pins*eccentricity*cos(pins*t)
        ay=radius*sin(t)-pins*eccentricity*sin(pins*t)
        length=hypot(ax,ay)
        points.append((cx+eccentricity+bx-roller_radius*ax/length,cy+by-roller_radius*ay/length))
    return points


def mechanism(canvas,cx,cy,radius,roller,eccentricity,dark=False):
    stroke=MINT if dark else TEAL
    canvas.polygon(cycloid_points(cx,cy,radius,roller,eccentricity),"#285c58" if dark else "#d0ebe5",stroke,2)
    for k in range(8):
        a=2*pi*k/8
        x,y=cx+radius*cos(a),cy+radius*sin(a)
        canvas.circle(x,y,roller,DARK if dark else "#f5f8f8",stroke,2)
    canvas.circle(cx+eccentricity,cy,radius*.29,DARK if dark else "#ffffff",stroke,2)
    canvas.circle(cx,cy,3.2,"#e8faf4" if dark else INK,"#e8faf4" if dark else INK,1)


# Social card: readable at the small previews used by messaging/search products.
card=Canvas(1200,630,DARK,"Cycloid Lab","Cycloidal gearbox simulator and generator with two-phase geometry, pressure-angle analysis and CAD exports.")
card.text(70,93,"OPEN-SOURCE ENGINEERING TOOL",18,"#87b6b0",True)
card.text(66,207,"Cycloid Lab",75,"#eff9f7",True)
card.text(70,280,"Cycloidal gearbox",37,"#c4e7df")
card.text(70,327,"simulator & generator",37,"#c4e7df")
card.text(70,414,"Two-phase geometry · Pressure angle",22,"#9bb7b9")
card.text(70,448,"CAD export",22,"#9bb7b9")
card.line([(70,534),(1130,534)],"#315054",1)
card.text(70,578,"agnaybakshi.github.io/cycloid-lab",20,"#91b1b1")
card.circle(936,300,176,None,"#3c6967",2)
mechanism(card,936,300,143,20.8541666667,11.3208333333,True)
card.save_png(PUBLIC/"social-preview.png")

# Favicon uses the same seven-lobe geometry as src/CycloidLogo.tsx.
icon=Canvas(36,36,DARK,"Cycloid Lab","Seven-lobe cycloidal disc surrounded by eight rollers.")
icon.circle(18,18,15.3,None,"#57988f",.8)
icon.polygon(cycloid_points(18,18,12,1.75,.95,count=280),"#285c58",MINT,.8)
for k in range(8):
    a=2*pi*k/8
    icon.circle(18+12*cos(a),18+12*sin(a),1.75,DARK,MINT,.8)
icon.circle(18.95,18,3.6,DARK,MINT,.8)
icon.circle(18,18,1.1,"#e8faf4","#e8faf4",.4)
icon.save_svg(PUBLIC/"favicon.svg")

# Eccentricity: full mechanism plus explicitly enlarged centre-distance detail.
ecc=Canvas(840,560,"#f4f8f7","Eccentricity and ring pitch diameter","The ring pitch diameter passes through the ring roller centres. Eccentricity e is the distance between the fixed input axis O and the disc axis C; the centre detail at right is enlarged.")
ecc.text(28,42,"Two different dimensions",24,INK,True)
ecc.circle(250,270,160,None,"#a2bdb8",1)
mechanism(ecc,250,270,160,23.3333333333,12.6666666667)
ecc.cross(262.6666666667,270)
ecc.line([(250,270),(250,456)],"#a2bdb8",1)
ecc.line([(90,294),(90,498)],"#a2bdb8",1)
ecc.line([(410,294),(410,498)],"#a2bdb8",1)
ecc.dimension(90,410,492,"Ring pitch diameter",18)
ecc.text(250,529,"Circle through roller centres",16,MUTED,False,"middle")
ecc.text(520,130,"Centre detail (enlarged)",21,INK,True)
ecc.circle(548,240,4,INK,INK,1)
ecc.cross(720,240)
ecc.text(548,219,"O",21,INK,True,"middle")
ecc.text(720,219,"C",21,TEAL,True,"middle")
ecc.line([(548,245),(548,293)],MUTED,1)
ecc.line([(720,245),(720,293)],MUTED,1)
ecc.dimension(548,720,284,"e",23)
ecc.text(520,352,"O  Fixed input axis",19,INK)
ecc.text(520,387,"C  Disc centre / eccentric axis",19,INK)
ecc.text(520,445,"e controls the disc's orbit.",18,MUTED)
ecc.text(520,474,"It is a distance, not a diameter.",18,MUTED)
ecc.save_svg(PUBLIC/"diagrams"/"eccentricity.svg")
ecc.save_png(PREVIEWS/"eccentricity.png")

# Output roller fits internally tangent to its nominal hole at this phase.
hole=Canvas(840,580,"#f4f8f7","Output hole diameter and eccentric motion allowance","At zero extra clearance, a 5 millimetre output roller fits in a 6.5 millimetre hole whose centre is offset 0.75 millimetres. The required hole diameter is roller diameter plus twice the eccentricity plus twice extra radial clearance.")
hole.text(28,42,"Output hole: motion allowance + clearance",24,INK,True)
scale=52
cx,cy=310,290
ox=cx-.75*scale
rh,ro=3.25*scale,2.5*scale
hole.circle(cx,cy,rh,"#ffffff",TEAL,2.5)
hole.circle(ox,cy,ro,"#dbe5e8","#506a76",2)
hole.circle(ox,cy,3,INK,INK,1)
hole.cross(cx,cy)
hole.text(ox-13,cy+26,"O",17,INK,True)
hole.text(cx+9,cy+26,"C",17,TEAL,True)
hole.line([(ox,cy-7),(ox,230)],MUTED,1)
hole.line([(cx,cy-7),(cx,230)],MUTED,1)
hole.dimension(ox,cx,233,"e = 0.75 mm",17)
hole.line([(ox-ro,cy),(ox-ro,95)],MUTED,1)
hole.line([(ox+ro,cy),(ox+ro,95)],MUTED,1)
hole.dimension(ox-ro,ox+ro,103,"Roller diameter: 5 mm",18)
hole.line([(cx-rh,cy),(cx-rh,495)],MUTED,1)
hole.line([(cx+rh,cy),(cx+rh,495)],MUTED,1)
hole.dimension(cx-rh,cx+rh,488,"Hole diameter: 6.5 mm",18)
hole.text(535,152,"Zero extra clearance",23,INK,True)
hole.text(535,198,"O  Output roller centre",19,INK)
hole.text(535,233,"C  Hole centre in the disc",19,INK)
hole.text(535,293,"Dₕ = Dₒ + 2e + 2c",25,TEAL,True)
hole.text(535,336,"6.5 = 5 + 2 × 0.75",21,INK)
hole.text(535,371,"c = 0 mm in this example",18,MUTED)
hole.text(535,431,"The 1.5 mm difference allows",17,MUTED)
hole.text(535,458,"eccentric motion; it is not",17,MUTED)
hole.text(535,485,"extra manufacturing clearance.",17,MUTED)
hole.text(28,548,"A larger hole adds c: one-sided radial clearance. Nominal geometry shown at one phase.",17,MUTED)
hole.save_svg(PUBLIC/"diagrams"/"output-hole-clearance.svg")
hole.save_png(PREVIEWS/"output-hole-clearance.png")
print("Generated favicon, 1200 x 630 social card, and two dimension diagrams.")
