# Tarih Savaslari - telefon icin birlik govdeleri (Blender betigi)
#
# Insan (bas, gozler, kaslar, sac, sakal, biyik, govde, harmani, kollar, eller, bacaklar, cizme), at (govde,
# kentaur govdesi, yele, kuyruk, yular, on/arka bacak, toynak) ve fil (govde, bacak, sirt ortusu) Blender
# metaball'lariyla organik olarak kurulur.
# Her parca uc kalite duzeyine (H yuksek, M orta, L dusuk) Decimate ile indirilir; Decimate ucgenleri
# ayrintinin oldugu yere (burun, kulak, diz) toplar, duz yuzeyde azaltir. Ortam golgesi (goz cukuru,
# koltuk alti, burun alti) isin izleyerek hesaplanir ve kose rengine yazilir. Oyun bu rengi millet
# rengiyle carpar (ten, kiyafet, at donu), bu yuzden tek model butun milletlere uyar.
#
# Cikti: web/models.js (sikistirilmis: Int16 konum, Int8 normal, Uint8 renk, Uint16 indeks; base64).
# Istege bagli: --blend DOSYA.blend (parcalari ve uc kalite duzeyini Blender'da incelemek icin).
#
# Calistirma (ikisinden biri):
#   blender -b -P tools/blender/models.py -- --blend design/blender/govdeler.blend
#   python3 -m pip install bpy && python3 tools/blender/models.py      (npm run models)
# Sonuc ayni girdiyle hep ayni dosyadir (sabit tohum). Oyun models.js yoksa eski kod modellerine doner.
#
# Koordinatlar oyundaki gibi yazilir (three.js: y yukari, +z ileri) ve Blender'a cevrilir
# (Blender: z yukari, -y ileri). Olculer oyundaki parca yerlesimiyle birebir eslesir (bkz. game.js
# armParts, legParts, human, horse, elephant). Kod yorumlari ASCII Turkce.
import bpy, bmesh, math, base64, struct, sys, os, random
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
def arg(name, default=None):
    return argv[argv.index(name) + 1] if name in argv else default
OUT = arg('--out', os.path.join(ROOT, 'web', 'models.js'))
BLEND = arg('--blend')

K = 0.574          # stiffness 2, threshold .6: yuzey yaricapi / element yaricapi
P3 = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))   # three -> Blender donusumu

def tb(x, y, z): return Vector((x, -z, y))
def bt(v): return Vector((v[0], v[2], -v[1]))

bpy.ops.wm.read_factory_settings(use_empty=True)
SC = bpy.context.scene

class Blob:
    """Bir parcanin metaball kumesi. Olculer yuzey olculeridir (metre, oyun koordinati)."""
    n = 0
    def __init__(self, res):
        Blob.n += 1
        nm = 'MB%02d' % Blob.n          # her parca ayri aile: isimleri farkli olmali
        self.mb = bpy.data.metaballs.new(nm)
        self.mb.resolution = res; self.mb.render_resolution = res; self.mb.threshold = .6
        self.ob = bpy.data.objects.new(nm, self.mb); SC.collection.objects.link(self.ob)
    def ball(self, p, r, neg=False):
        e = self.mb.elements.new(type='BALL'); e.co = tb(*p); e.radius = r/K; e.stiffness = 2; e.use_negative = neg; return e
    def ell(self, p, sx, sy, sz, rot=(0, 0, 0), neg=False):
        m = max(sx, sy, sz); e = self.mb.elements.new(type='ELLIPSOID'); e.co = tb(*p); e.radius = m/K; e.stiffness = 2; e.use_negative = neg
        e.size_x, e.size_y, e.size_z = sx/m, sz/m, sy/m          # Blender yerel: x, y(=three z), z(=three y)
        R = Matrix.Rotation(rot[2], 3, 'Z') @ Matrix.Rotation(rot[1], 3, 'Y') @ Matrix.Rotation(rot[0], 3, 'X')
        e.rotation = (P3 @ R @ P3.inverted()).to_quaternion(); return e
    def cap(self, a, b, r, neg=False):
        A, B = tb(*a), tb(*b); d = B - A
        e = self.mb.elements.new(type='CAPSULE'); e.co = (A + B)/2; e.radius = r/K; e.stiffness = 2; e.use_negative = neg
        e.size_x = d.length/2; e.rotation = Vector((1, 0, 0)).rotation_difference(d.normalized()); return e
    def chain(self, pts, rads):
        """Konik zincir: ardisik kapsuller ve uclarda yaricapi degisen toplar."""
        for i in range(len(pts) - 1):
            n = 3
            for k in range(n):
                t0, t1 = k/n, (k + 1)/n
                a = [pts[i][j] + (pts[i + 1][j] - pts[i][j])*t0 for j in range(3)]
                b = [pts[i][j] + (pts[i + 1][j] - pts[i][j])*t1 for j in range(3)]
                self.cap(a, b, rads[i] + (rads[i + 1] - rads[i])*(t0 + t1)/2)
    def mesh(self):
        me = bpy.data.meshes.new_from_object(self.ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        bpy.data.objects.remove(self.ob); return me

def bm_of(me):
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6); return bm

def clip(bm, co, no, fill=True):
    """Duzlemin normal tarafini keser; acik kenari duz kapakla kapatir (taban, toynak, kesik)."""
    geom = list(bm.verts) + list(bm.edges) + list(bm.faces)
    bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-6, plane_co=tb(*co), plane_no=tb(*no), clear_outer=True)
    if fill:
        edges = [e for e in bm.edges if e.is_boundary]
        if edges: bmesh.ops.holes_fill(bm, edges=edges, sides=0)

def deform(bm, fn):
    for v in bm.verts:
        p = fn(bt(v.co)); v.co = tb(*p)

def decimate(me, tris, sharp_deg=None):
    """Decimate: ucgenler ayrintili bolgelere toplanir. Once x eksenine simetrik denenir; simetri
    hedefe inmeye izin vermezse (kucuk parcalarda) simetrisiz yapilir."""
    bm = bm_of(me); bmesh.ops.triangulate(bm, faces=bm.faces); n0 = len(bm.faces); bm.to_mesh(me); bm.free()
    out = None
    for sym in (True, False):
        ob = bpy.data.objects.new('tmp', me); SC.collection.objects.link(ob)
        md = ob.modifiers.new('dec', 'DECIMATE'); md.ratio = min(1.0, tris/max(1, n0)); md.use_symmetry = sym; md.symmetry_axis = 'X'
        out = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        bpy.data.objects.remove(ob)
        if len(out.polygons) <= tris*1.06: break
    bm = bm_of(out); bmesh.ops.triangulate(bm, faces=bm.faces)
    if sharp_deg:                                             # taban/kapak kenari keskin kalsin
        sharp = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(sharp_deg)]
        if sharp: bmesh.ops.split_edges(bm, edges=sharp)
    bm.to_mesh(out); bm.free(); return out

# kosinus agirlikli yarim kure yonleri (sabit tohum: her calistirmada ayni sonuc)
_rng = random.Random(7)
DIRS = []
for i in range(64):
    u, v = (i + .5)/64, _rng.random()
    r, a = math.sqrt(u), 2*math.pi*v
    DIRS.append(Vector((r*math.cos(a), r*math.sin(a), math.sqrt(max(0, 1 - u)))))

class AOField:
    """Ortam golgesi (isin izleme). Yogun bir agda (~4000 ucgen) hesaplanir, komsu koselerle yumusatilir;
    her kalite duzeyi en yakin noktalardan agirlikli ortalamayla okur. Boylece seyrek agda uzun ucgenler
    boyunca koyu cizgi olusmaz ve uc kalite duzeyi ayni golgeyi tasir."""
    def __init__(self, base, reach, power):
        me = decimate(base.copy(), 4000)
        bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table()
        tree = BVHTree.FromBMesh(bm); ao = []
        for v in bm.verts:
            n = v.normal.normalized(); t = n.orthogonal().normalized(); b = n.cross(t)
            o = v.co + n*reach*.004; hit = 0
            for d in DIRS:
                if tree.ray_cast(o, t*d.x + b*d.y + n*d.z, reach)[0] is not None: hit += 1
            ao.append(1 - power*hit/len(DIRS))
        for _ in range(3):                                       # komsularla yumusat
            ao = [(ao[v.index] + sum(ao[e.other_vert(v).index] for e in v.link_edges))/(1 + len(v.link_edges)) for v in bm.verts]
        self.kd = KDTree(len(bm.verts))
        for v in bm.verts: self.kd.insert(v.co, v.index)
        self.kd.balance(); self.ao = ao; bm.free(); bpy.data.meshes.remove(me)
    def at(self, co):
        s = w = 0
        for (_, i, d) in self.kd.find_n(co, 5):
            k = 1/(d + 1e-4); s += self.ao[i]*k; w += k
        return s/w

def ao_colors(me, field, tint):
    """Kose rengi = ortam golgesi x bolge rengi (tint). Donus: [(r,g,b)]."""
    out = []
    for v in me.vertices:
        k = field.at(v.co); c = tint(bt(v.co), bt(v.normal)) if tint else (1, 1, 1)
        out.append((c[0]*k, c[1]*k, c[2]*k))
    return out

MODELS = {}       # ad -> {lod: kayit}
BLOBJ = []        # .blend icin nesneler
def emit(name, base, lods, reach, power=.75, tint=None, norm=None, mirror=False, sharp=None):
    """base: yuksek cozunurluklu ana mesh. lods: {'H':ucgen, 'M':..., 'L':...}. norm: (C, S) normallestirme."""
    MODELS.setdefault(name, {})
    field = AOField(base, reach, power)
    # normal aktarimi: seyrek agin koseleri yogun agin (metaball yuzeyi) yumusak normallerini alir;
    # boylece az ucgenle de yuzey yuvarlak gorunur (oyun sanatindaki "normal transfer")
    nkd = KDTree(len(base.vertices))
    for v in base.vertices: nkd.insert(v.co, v.index)
    nkd.balance()
    def nrm(co, own):
        acc = Vector((0, 0, 0))
        for (_, i, d) in nkd.find_n(co, 8): acc += base.vertices[i].normal/(d + 1e-4)
        acc.normalize()
        return own if sharp and acc.angle(own, 0) > math.radians(45) else acc
    for lod, tris in lods.items():
        me = decimate(base.copy(), tris, sharp); me.name = name + '_' + lod
        cols = ao_colors(me, field, tint)
        P, N, I = [], [], []
        for v in me.vertices:
            p, n = bt(v.co), bt(nrm(v.co, v.normal.copy()))
            if mirror: p.x, n.x = -p.x, -n.x
            if norm:
                C, S = norm; p = Vector(((p.x - C[0])/S[0], (p.y - C[1])/S[1], (p.z - C[2])/S[2]))
                n = Vector((n.x*S[0], n.y*S[1], n.z*S[2]))
            P.append(p); N.append(n.normalized())
        for f in me.polygons:
            a, b, c = f.vertices
            I += [a, c, b] if mirror else [a, b, c]
        MODELS[name][lod] = (P, N, cols, I)
        # .blend: kose rengini oznitelik olarak sakla (Blender'da "Attribute" renk gorunumu)
        ca = me.color_attributes.new('ortam', 'FLOAT_COLOR', 'POINT')
        for i, c in enumerate(cols): ca.data[i].color = (c[0], c[1], c[2], 1)
        ob = bpy.data.objects.new(me.name, me)
        ob['oyun_norm_C'] = list(norm[0]) if norm else [0, 0, 0]; ob['oyun_norm_S'] = list(norm[1]) if norm else [1, 1, 1]
        if mirror: ob.scale.x = -1
        BLOBJ.append((lod, name, ob))
        print('  %-8s %s %5d ucgen %5d kose' % (name, lod, len(me.polygons), len(me.vertices)))

def smoothstep(a, b, x):
    t = max(0, min(1, (x - a)/(b - a))); return t*t*(3 - 2*t)
def near(p, c, r):
    d = math.sqrt((p.x - c[0])**2 + (p.y - c[1])**2 + (p.z - c[2])**2); return max(0, 1 - d/r)
def mix(a, b, t): return tuple(a[i] + (b[i] - a[i])*t for i in range(3))
def noise(p, f, amp):
    """Ucuz kumas/deri dokusu: kose rengine kucuk dalgalanma."""
    s = math.sin(p.x*f*1.7 + math.sin(p.y*f*.9)*2) * math.sin(p.z*f*1.3 + p.y*f*.6)
    return 1 + amp*s

# ===================================================================== INSAN
# bas: hd grubu koordinatinda (oyunda part(geo, ten, 1,1,1, 0,0,0, hd))
def build_head():
    b = Blob(.005)
    b.ell((0, 1.128, -.008), .118, .136, .134)                 # kafatasi (arkaya uzun)
    b.ell((0, 1.075, .05), .094, .092, .082)                   # yuz kitlesi
    b.ell((0, 1.005, .058), .074, .046, .066)                  # alt cene
    b.ball((0, .99, .108), .03)                                # cene ucu
    for sd in (-1, 1):
        b.ball((sd*.062, 1.078, .094), .03)                    # elmacik kemigi
        b.ell((sd*.07, 1.03, .045), .03, .04, .05)             # cene kosesi
        b.ell((sd*.121, 1.098, -.006), .012, .034, .023, (0, -sd*.25, 0))   # kulak
        b.ball((sd*.046, 1.116, .124), .021, neg=True)         # goz cukuru
    b.cap((-.058, 1.146, .117), (.058, 1.146, .117), .021)     # kas kemeri
    b.cap((0, 1.13, .132), (0, 1.072, .156), .015)             # burun kemeri
    b.ball((0, 1.066, .155), .019)                             # burun ucu
    for sd in (-1, 1): b.ball((sd*.017, 1.063, .142), .013)    # burun kanatlari
    b.ell((0, 1.034, .127), .031, .009, .012)                  # ust dudak
    b.ell((0, 1.019, .123), .026, .01, .012)                   # alt dudak
    b.cap((0, .995, -.03), (0, .86, -.02), .058)               # boyun: cenenin arkasinda, ince (govdeye gomulur)
    b.ell((0, .89, -.01), .08, .05, .066)                      # boyun koku
    me = b.mesh(); bm = bm_of(me)
    clip(bm, (0, .84, 0), (0, -1, 0), fill=False)              # boynun alt ucu govdenin icinde kalir
    bm.to_mesh(me); bm.free()
    def tint(p, n):
        c = (1, 1, 1)
        c = mix(c, (.86, .62, .6), near(p, (0, 1.027, .126), .03)*.9)        # dudak
        c = mix(c, (.92, .78, .74), near(p, (0, 1.07, .15), .03)*.25)        # burun ucu hafif kizil
        return c
    emit('head', me, {'H': 380, 'M': 220, 'L': 120}, .09, .8, tint)

def build_eyes():
    # goz: beyaz ak, ortada koyu goz bebegi (oyunda parca rengi beyaz verilir, renk koselerde)
    b = Blob(.0016)
    for sd in (-1, 1): b.ell((sd*.046, 1.117, .119), .0155, .0098, .009)
    def tint(p, n):
        cx = .046 if p.x > 0 else -.046
        k = smoothstep(.0095, .004, math.hypot(p.x - cx, (p.y - 1.117)*1.2))*smoothstep(-.2, .5, n.z)
        return mix((.76, .72, .66), (.1, .07, .05), k)
    emit('eyes', b.mesh(), {'H': 72, 'M': 36, 'L': 16}, .02, .2, tint)

def build_brows():
    b = Blob(.0025)
    for sd in (-1, 1):
        b.cap((sd*.024, 1.147, .136), (sd*.07, 1.152, .118), .0085)
    emit('brows', b.mesh(), {'H': 28, 'M': 14}, .02, .3)

def build_hair():
    b = Blob(.005)
    b.ell((0, 1.128, -.012), .133, .15, .15)
    b.ell((0, 1.06, -.096), .12, .085, .074)                   # ense
    me = b.mesh(); bm = bm_of(me)
    # sac cizgisi: onde alin ustunde, yanlarda kulak ustunde, arkada ensede
    clip(bm, (0, 1.118, 0), (0, -1, .5), fill=False)
    bm.to_mesh(me); bm.free()
    def tint(p, n):
        a = math.atan2(p.x, p.z)
        return (.84 + .16*math.sin(a*26 + p.y*30),)*3            # sac telleri: ince seritler
    emit('hair', me, {'H': 170, 'M': 96, 'L': 54}, .05, .5, tint)

def build_beard():
    b = Blob(.004)
    b.ell((0, .968, .112), .066, .056, .05)                    # cene ucu
    for sd in (-1, 1): b.ell((sd*.074, 1.02, .068), .037, .06, .054, (0, 0, sd*.15))   # yanaklar
    b.ell((0, .998, .078), .09, .06, .064)                     # cene hatti
    me = b.mesh()
    def tint(p, n): return (.86 + .14*math.sin(p.x*140 + p.y*60),)*3
    emit('beard', me, {'H': 170, 'M': 80, 'L': 36}, .05, .45, tint)

def build_stache():
    b = Blob(.002)
    for sd in (-1, 1): b.cap((sd*.006, 1.046, .149), (sd*.042, 1.03, .132), .0085)
    emit('stache', b.mesh(), {'H': 28, 'M': 14}, .02, .3)

# govde: h grubu; oyunda part(GE.torso, renk, .46, .52, .3, 0, .73, 0, h) ile ayni yere oturur
TORSO_N = ((0, .73, 0), (.46, .52, .3))
TORSO = {}
def build_torso():
    b = Blob(.007)
    b.ell((0, .82, 0), .19, .15, .132)                        # gogus kafesi
    b.ell((0, .655, .012), .152, .12, .108)                    # karin
    b.ell((0, .52, 0), .176, .08, .118)                        # kalca
    for sd in (-1, 1):
        b.ell((sd*.078, .862, .082), .086, .056, .05, (0, 0, -sd*.12))   # gogus kaslari
        b.ell((sd*.1, .8, -.058), .1, .125, .068)              # sirt (latissimus)
        b.ell((sd*.088, .885, -.092), .06, .06, .03, (0, 0, sd*.2))      # kurek kemikleri
        b.cap((sd*.035, .985, -.02), (sd*.2, .925, -.01), .044) # trapez: boyundan omza egimli
        b.ball((sd*.19, .912, 0), .048)                        # omuz basi
        b.ell((sd*.13, .6, .02), .05, .1, .08)                 # yan karin (oblik)
    b.cap((0, .94, 0), (0, 1.0, 0), .062)                      # boyun yuvasi
    b.cap((0, .93, -.148), (0, .6, -.124), .017, neg=True)     # omurga cukuru
    b.cap((0, .79, .147), (0, .6, .128), .009, neg=True)       # karin ortasi cizgisi
    me = b.mesh(); TORSO['base'] = me
    def tint(p, n): return (noise(p, 60, .04),)*3
    emit('torso', me, {'H': 340, 'M': 190}, .2, .7, tint, TORSO_N)

def build_tabard():
    # harmani: govde yuzeyinin gogus hizasindan asagisi kopyalanir, 2 cm disari itilir
    # (ustte zincir zirh gorunur). Govdenin kendi yuzeyinden turedigi icin zirh hicbir yerde disari tasmaz.
    bm = bm_of(TORSO['base'])
    bm.normal_update()
    for v in bm.verts: v.co = v.co + v.normal*.02                 # seyrek agin kirisleri iceri kacar: pay birakilir
    clip(bm, (0, .866, 0), (0, 1, 0), fill=False); clip(bm, (0, .462, 0), (0, -1, 0), fill=False)
    # kalinlik verilmez: ic yuzu govdenin altinda kalir, kesikteki ince ucgenler solidify'da diken yapiyordu
    me = bpy.data.meshes.new('tabard'); bm.to_mesh(me); bm.free()
    def tint(p, n): return (noise(p, 60, .04)*(.8 if p.y > .845 or p.y < .49 else 1),)*3   # kenar serit
    emit('tabard', me, {'H': 240, 'M': 120}, .2, .5, tint, sharp=70)

# kol: omuz pivotu (0,0,0); oyunda armParts ile ayni yerlesim
UARM_N = ((-.01, -.11, 0), (.145, .27, .14))
FARM_N = ((0, -.355, .008), (.12, .23, .115))
def build_arm():
    b = Blob(.005)
    b.ell((0, -.03, 0), .07, .078, .07)                        # deltoid
    b.ell((0, -.14, .016), .052, .082, .054)                   # pazi
    b.ell((0, -.13, -.018), .05, .092, .05)                    # arka kol
    b.ball((0, -.258, -.008), .043)                            # dirsek
    emit('uarm', b.mesh(), {'H': 110, 'M': 60}, .1, .55, None, UARM_N)
    b = Blob(.004)
    b.ell((0, -.282, .006), .052, .075, .046)                  # on kol kas kitlesi (dirsekte genis)
    b.cap((0, -.33, .008), (0, -.45, .008), .031)
    b.ell((0, -.466, .008), .034, .02, .026)                   # bilek
    emit('farm', b.mesh(), {'H': 90, 'M': 50}, .08, .5, None, FARM_N)

def build_hand():
    # yumruk: avuc, kivrik parmaklar, eklem sirasi, basparmak (sag el; sol el aynalanir)
    b = Blob(.0028)
    b.ell((0, -.492, .008), .039, .046, .024)                  # avuc
    b.ell((0, -.538, .022), .036, .026, .032)                  # kivrik parmaklar
    b.cap((-.027, -.522, .04), (.027, -.522, .04), .019)       # eklem sirasi
    b.cap((.034, -.488, .022), (.03, -.528, .05), .0135)       # basparmak
    for k in range(3): b.cap((-.018 + k*.018, -.528, .062), (-.018 + k*.018, -.556, .045), .004, neg=True)   # parmak araliklari
    me = b.mesh()
    emit('hand', me, {'H': 84, 'M': 42}, .05, .55)
    emit('handL', me, {'H': 84, 'M': 42}, .05, .55, mirror=True)

# bacak: kalca pivotu; LEGK = (.46 + .14)/.46 ile uzatilmis olculer (legParts ile ayni)
LK = (.46 + .14)/.46
THIGH_N = ((0, -.13*LK, 0), (.19, .27*LK, .19))
CALF_N = ((0, -.355*LK, -.005), (.15, .24*LK, .155))
def build_leg():
    b = Blob(.006)
    b.ell((0, -.08, .004), .098, .13, .098)                    # uyluk kok
    b.ell((0, -.2, .03), .075, .125, .066)                     # on uyluk (quadriceps)
    b.ell((0, -.185, -.03), .07, .13, .06)                     # arka uyluk
    b.ball((0, -.35, .01), .054)                               # diz
    b.ball((0, -.345, .05), .025)                              # diz kapagi
    emit('thigh', b.mesh(), {'H': 110, 'M': 60}, .12, .55, None, THIGH_N)
    b = Blob(.005)
    b.ell((0, -.372, -.026), .058, .088, .055)                 # baldir kasi (arkada)
    b.cap((0, -.3, .014), (0, -.6, .004), .036)                # incik
    b.ell((0, -.6, 0), .034, .03, .034)                        # ayak bilegi
    emit('calf', b.mesh(), {'H': 100, 'M': 56}, .1, .5, None, CALF_N)

def build_boot():
    # cizme: konc + ayak + topuk + burun; duz kosele taban (koyu)
    b = Blob(.004)
    b.cap((0, -.46, -.004), (0, -.575, -.002), .05)            # konc
    b.ell((0, -.452, -.004), .057, .016, .056)                 # konc agzi (kivrik kenar)
    b.ell((0, -.585, .05), .048, .032, .108)                   # ayak
    b.ball((0, -.588, .138), .036)                             # burun
    b.ball((0, -.584, -.044), .04)                             # topuk
    me = b.mesh(); bm = bm_of(me)
    clip(bm, (0, -.607, 0), (0, -1, 0))                       # duz taban
    bm.to_mesh(me); bm.free()
    def tint(p, n):
        k = .55 if p.y < -.6 or n.y < -.8 else 1                # kosele taban
        return (k*noise(p, 90, .05),)*3
    emit('boot', me, {'H': 130, 'M': 70}, .08, .5, tint, sharp=70)

# ===================================================================== AT
# horse() grubu: yer y=0, bacak ustu y=.82, on bacak z=.42, arka z=-.46, eyer y~1.36
def horse_core(b, head):
    b.ell((0, 1.08, -.05), .25, .27, .5)                       # govde (barrel)
    b.ell((0, 1.05, .42), .22, .26, .2)                        # gogus
    b.ell((0, 1.29, .3), .12, .12, .17)                        # cidago (withers)
    b.ell((0, .92, -.02), .21, .16, .4)                        # karin
    b.ell((0, 1.2, -.5), .2, .16, .21)                         # sagri
    for sd in (-1, 1):
        b.ell((sd*.125, 1.04, .4), .1, .21, .14, (.25, 0, 0))  # omuz kaslari
        b.ball((sd*.11, 1.12, -.46), .215)                     # kalca (yuvarlak but)
        b.ell((sd*.12, .94, -.5), .09, .17, .13)               # arka uyluk (gaskin ustu)
        b.ell((sd*.13, .9, .42), .085, .13, .1)                # on kol koku
    b.cap((0, 1.22, -.68), (0, 1.17, -.76), .05)               # kuyruk koku
    if head:
        # boyun: cidagodan ense noktasina, yukari incelen derin kesit
        pts = [(0, 1.16, .46), (0, 1.36, .6), (0, 1.56, .72), (0, 1.74, .8)]
        sem = [(.13, .2, .17), (.115, .17, .14), (.1, .14, .12), (.085, .11, .1)]
        for (p, s) in zip(pts, sem): b.ell(p, s[0], s[1], s[2], (-.75, 0, 0))
        b.ell((0, 1.42, .52), .09, .2, .1, (-.75, 0, 0))       # boyun alti (gerdan)
        # bas: genis alin ve yanaklar, buruna dogru incelen yuz, yumusak burun ucu
        b.ell((0, 1.78, .9), .088, .1, .115, (-.6, 0, 0))      # alin / ense
        for sd in (-1, 1): b.ball((sd*.055, 1.69, .9), .062)   # yanak (jowl)
        b.chain([(0, 1.75, .95), (0, 1.62, 1.04), (0, 1.5, 1.13)], [.075, .066, .06])   # yuz
        b.ell((0, 1.48, 1.16), .068, .07, .075)                # burun ucu
        b.ell((0, 1.44, 1.11), .05, .035, .06)                 # alt dudak / cene
        for sd in (-1, 1):
            b.ball((sd*.034, 1.47, 1.215), .016, neg=True)     # burun delikleri
            b.ball((sd*.084, 1.75, .965), .022)                # goz cikintisi
            b.ell((sd*.05, 1.92, .84), .022, .065, .03, (.15, 0, -sd*.2))   # kulaklar
    else:
        b.ell((0, 1.3, .52), .16, .14, .14)                    # kentaur: insan govdesinin oturdugu gogus
def horse_tint(p, n):
    c = (noise(p, 14, .03),)*3
    c = mix(c, (.62, .6, .58), smoothstep(1.2, 1.12, p.z)*smoothstep(1.58, 1.5, p.y))   # koyu burun
    for sd in (-1, 1):
        c = mix(c, (.08, .06, .05), near(p, (sd*.098, 1.752, .97), .028))              # gozler
        c = mix(c, (.3, .25, .24), near(p, (sd*.034, 1.47, 1.22), .026))               # burun delikleri
    return c
HORSE = {}
def build_horse():
    b = Blob(.014); horse_core(b, True); me = b.mesh(); HORSE['base'] = me
    emit('hbody', me, {'H': 1100, 'M': 600, 'L': 280}, .35, .55, horse_tint)
    b = Blob(.014); horse_core(b, False)
    emit('hbodyNH', b.mesh(), {'H': 800, 'M': 450, 'L': 200}, .35, .55, horse_tint)

def build_mane():
    b = Blob(.006)
    # yele: ense noktasindan cidagoya boyun sirti boyunca, hafif saga dokulen
    for i in range(9):
        t = i/8
        p = (.03*t + .01, 1.86 - .5*t, .82 - .48*t)
        b.ell(p, .028, .075, .06, (-.75 - .2*t, 0, .2))
    b.ell((0, 1.87, .9), .028, .05, .03, (.6, 0, 0))           # perce
    me = b.mesh()
    def tint(p, n): return (.85 + .15*math.sin(p.z*120 + p.y*40),)*3
    emit('hmane', me, {'H': 96, 'M': 52, 'L': 22}, .1, .5, tint)

def build_tail():
    b = Blob(.006)
    b.chain([(0, 1.22, -.71), (0, 1.15, -.83), (0, .96, -.92), (0, .7, -.95), (0, .56, -.93)], [.034, .048, .062, .058, .032])
    me = b.mesh()
    def tint(p, n): return (.84 + .16*math.sin(p.x*160 + p.z*30),)*3
    emit('htail', me, {'H': 100, 'M': 50, 'L': 24}, .12, .5, tint)

def build_bridle():
    # yular: burunluk, yanak kayislari, tepelik, alinlik, gerdanlik, gem halkalari. Yol noktalari once
    # yaklasik verilir, sonra at basinin yuzeyine oturtulup 9 mm disari itilir (kayis deriye yapisik durur).
    base = HORSE.get('base')
    bm = bmesh.new(); bm.from_mesh(base); tree = BVHTree.FromBMesh(bm)
    def snap(p, off=.009):
        loc, nor, _, _ = tree.find_nearest(tb(*p)); q = bt(loc + nor.normalized()*off); return (q.x, q.y, q.z)
    def strap(pts, r=.0075, n=4):
        P = []
        for i in range(len(pts) - 1):
            for k in range(n): P.append(snap([pts[i][j] + (pts[i + 1][j] - pts[i][j])*k/n for j in range(3)]))
        P.append(snap(pts[-1]))
        for i in range(len(P) - 1): b.cap(P[i], P[i + 1], r)
    b = Blob(.0026)
    c = Vector((0, 1.575, 1.07)); u = Vector((0, .584, .811))
    ring = [tuple(c + Vector((math.cos(a)*.08, 0, 0)) + u*math.sin(a)*.08) for a in [k/12*2*math.pi for k in range(13)]]
    strap(ring, n=1)                                                          # burunluk
    for sd in (-1, 1):
        strap([(sd*.08, 1.575, 1.07), (sd*.09, 1.7, .94), (sd*.085, 1.85, .82), (sd*.03, 1.94, .78), (0, 1.95, .78)])   # yanak kayisi + tepelik
        strap([(sd*.085, 1.83, .85), (sd*.04, 1.87, .97), (0, 1.875, .99)])   # alinlik
        strap([(sd*.085, 1.82, .82), (sd*.05, 1.66, .8), (0, 1.62, .8)])      # gerdanlik
        b.ball(snap((sd*.075, 1.47, 1.12), .004), .014)                       # gem halkasi
    bm.free()
    emit('hbridle', b.mesh(), {'H': 140, 'M': 70}, .04, .3)

def leg_tint(p, n):
    k = 1 - .2*smoothstep(-.34, -.46, p.y) - .1*smoothstep(-.64, -.72, p.y)   # dizden asagi koyulasir
    return (k,)*3
def build_hlegs():
    for name, hind in (('hlegF', False), ('hlegH', True)):
        b = Blob(.005)
        if hind:
            b.chain([(0, .02, -.02), (0, -.15, -.04), (0, -.33, -.062)], [.088, .068, .044])   # but - gaskin, topuga incelir
            b.ell((0, -.1, -.045), .07, .14, .095)             # gaskin kasi
            b.ell((0, -.36, -.062), .04, .055, .056)           # topuk eklemi (hock)
            b.cap((0, -.39, -.056), (0, -.66, -.012), .029)    # incik kemigi
        else:
            b.chain([(0, .02, 0), (0, -.15, .002), (0, -.33, .008)], [.084, .066, .046])     # on kol, dize incelir
            b.ell((0, -.1, .012), .074, .13, .08)              # on kol kasi
            b.ell((0, -.355, .01), .046, .05, .046)            # diz (carpus)
            b.cap((0, -.37, .006), (0, -.66, .0), .029)
        b.ell((0, -.52, -.03), .02, .12, .02)                  # arka tendon
        b.ball((0, -.685, -.004), .041)                        # topuz (fetlock)
        b.cap((0, -.69, .0), (0, -.755, .028), .027)           # bilek (pastern)
        emit(name, b.mesh(), {'H': 150, 'M': 80, 'L': 40}, .1, .5, leg_tint)
    # toynak: one egimli kesik koni, duz taban
    b = Blob(.003)
    b.ell((0, -.785, .03), .05, .045, .056)
    me = b.mesh(); bm = bm_of(me)
    clip(bm, (0, -.82, 0), (0, -1, 0)); clip(bm, (0, -.755, 0), (0, 1, -.35), fill=False)
    bm.to_mesh(me); bm.free()
    emit('hoof', me, {'H': 40, 'M': 22, 'L': 12}, .03, .3, sharp=70)

# ===================================================================== FIL
EBASE = {}
def build_elephant():
    b = Blob(.03)
    b.ell((0, 2.0, -.05), .62, .62, 1.0)                       # govde
    b.ell((0, 2.05, .55), .58, .6, .5)                         # omuz kitlesi
    b.ell((0, 1.95, -.75), .55, .56, .45)                      # sagri
    b.ell((0, 1.72, 0), .54, .44, .85)                         # karin
    b.ell((0, 2.38, 1.22), .42, .5, .42)                       # bas
    for sd in (-1, 1):
        b.ball((sd*.14, 2.72, 1.3), .2)                        # alin tumsekleri
        b.ell((sd*.5, 2.32, 1.05), .06, .44, .36, (0, sd*.35, 0))   # kulaklar
        b.ell((sd*.36, 1.75, .55), .2, .35, .25)               # on bacak koku
        b.ell((sd*.36, 1.72, -.68), .22, .38, .3)              # arka bacak koku
    b.chain([(0, 2.15, 1.55), (0, 1.62, 1.8), (0, 1.05, 1.86), (0, .62, 1.96), (0, .5, 2.06)], [.2, .15, .11, .085, .07])   # hortum
    b.cap((0, 2.2, -1.05), (0, 1.45, -1.13), .03)              # kuyruk
    b.ball((0, 1.92, 1.5), .1, neg=True)                       # agiz
    me = b.mesh(); EBASE['me'] = me
    def tint(p, n):
        c = (noise(p, 9, .06)*(1 - .05*math.sin(p.y*40)),)*3   # kirisik deri
        for sd in (-1, 1): c = mix(c, (.12, .1, .1), near(p, (sd*.335, 2.45, 1.47), .05))   # gozler
        return c
    emit('ebody', me, {'H': 1200, 'M': 650, 'L': 300}, .9, .7, tint)
    b = Blob(.012)
    b.ell((0, -.25, 0), .24, .36, .26)                         # ust bacak
    b.cap((0, -.3, 0), (0, -1.25, .01), .19)                   # sutun
    b.ell((0, -.78, .02), .2, .08, .21)                        # diz
    b.ell((0, -1.33, .02), .215, .085, .225)                   # ayak
    me = b.mesh(); bm = bm_of(me)
    clip(bm, (0, -1.4, 0), (0, -1, 0))
    bm.to_mesh(me); bm.free()
    def ltint(p, n):
        c = (noise(p, 11, .06),)*3
        for k in (-1, 0, 1):                                    # tirnaklar (acik renk)
            a = k*.6; c = mix(c, (1.3, 1.25, 1.15), near(p, (math.sin(a)*.21, -1.35, math.cos(a)*.22), .06))
        return c
    emit('eleg', me, {'H': 140, 'M': 70, 'L': 36}, .5, .6, ltint, sharp=70)
    # sirt ortusu: govde yuzeyi kopyalanir, 4 cm disari itilir (seyrek govde kirisleri altta kalir) ve sirt
    # bolgesi duz kenarlarla kesilir (millet rengi). Kalinlik verilmez: kalin kabukta ic ve dis yuz esit maliyetli
    # oldugundan Decimate her calismada baska kenari secer (cikti degisir); tek katman butceyi ayrintiya verir.
    bm = bm_of(EBASE['me'])
    bm.normal_update()
    for v in bm.verts: v.co = v.co + v.normal*.04
    clip(bm, (0, 2.02, 0), (0, -1, 0), fill=False)                 # alt kenar
    clip(bm, (0, 0, .4), (0, 0, 1), fill=False); clip(bm, (0, 0, -.88), (0, 0, -1), fill=False)   # boyun / sagri
    me = bpy.data.meshes.new('ecloth'); bm.to_mesh(me); bm.free()
    t = bmesh.new(); t.from_mesh(me); tr = BVHTree.FromBMesh(t)
    loc = tr.ray_cast(tb(0, 6, -.3), Vector((0, 0, -1)))[0]
    print('  fil sirti (ortu ustu) y =', round(bt(loc).y, 3) if loc else None); t.free()
    def ctint(p, n): return (noise(p, 14, .05)*(.72 if p.y < 2.12 else 1),)*3   # kumas dokusu, alt kenar koyu serit
    emit('ecloth', me, {'H': 220, 'M': 120, 'L': 60}, .3, .4, ctint)

# ===================================================================== cikti
def pack(P, N, C, I):
    """Normaller yogun agdan aktarildigi icin dosyaya yazilir (Int8). Gri renk tek kanal."""
    mn = [min(p[a] for p in P) for a in range(3)]; mx = [max(p[a] for p in P) for a in range(3)]
    ext = [max(1e-6, mx[a] - mn[a]) for a in range(3)]
    pos = b''.join(struct.pack('<3h', *[int(round((p[a] - mn[a])/ext[a]*65534 - 32767)) for a in range(3)]) for p in P)
    q = lambda x: max(0, min(255, int(round(x*200))))           # 200 = 1.0 (1.27'ye kadar parlatir)
    gray = all(q(c[0]) == q(c[1]) == q(c[2]) for c in C)
    col = bytes(q(c[0]) for c in C) if gray else b''.join(struct.pack('<3B', q(c[0]), q(c[1]), q(c[2])) for c in C)
    nor = b''.join(struct.pack('<3b', *[max(-127, min(127, int(round(n[a]*127)))) for a in range(3)]) for n in N)
    idx = struct.pack('<%dH' % len(I), *I)
    e = lambda b: base64.b64encode(b).decode('ascii')
    return '[[%s],"%s","%s","%s","%s"]' % (','.join('%.5f' % v for v in mn + ext), e(pos), e(nor), e(col), e(idx))

def main():
    steps = [build_head, build_eyes, build_brows, build_hair, build_beard, build_stache, build_torso, build_tabard, build_arm, build_hand,
             build_leg, build_boot, build_horse, build_mane, build_tail, build_bridle, build_hlegs, build_elephant]
    only = arg('--only')
    for f in steps:
        if only and f.__name__ not in only.split(','): continue
        print(f.__name__); f()
    lines = ['/* Tarih Savaslari - birlik govdeleri. tools/blender/models.py tarafindan uretilir, elle duzenleme. */',
             '/* Kayit: [[minx,miny,minz,genx,geny,genz], konum Int16, normal Int8, renk Uint8 (200=1; gri ise tek kanal), indeks Uint16] (base64) */',
             'window.MODELS = {']
    for name in MODELS:
        lods = ','.join('%s:%s' % (lod, pack(*MODELS[name][lod])) for lod in MODELS[name])
        lines.append('  %s: {%s},' % (name, lods))
    lines.append('};')
    if not only:
        with open(OUT, 'w') as fh: fh.write('\n'.join(lines) + '\n')
        print('yazildi:', OUT, os.path.getsize(OUT), 'bayt')
    if BLEND:
        for c in list(SC.collection.children): SC.collection.children.unlink(c)
        cols = {}
        for i, (lod, name, ob) in enumerate(BLOBJ):
            if lod not in cols:
                cols[lod] = bpy.data.collections.new('Kalite_' + lod); SC.collection.children.link(cols[lod])
            cols[lod].objects.link(ob)
        xs = {}
        for lod, name, ob in BLOBJ:
            k = xs.get(lod, 0); xs[lod] = k + 1
            ob.location.x += (k % 8)*1.2 + 'HML'.index(lod)*12; ob.location.y += (k // 8)*2.5
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(BLEND))
        print('kaydedildi:', BLEND)

main()
