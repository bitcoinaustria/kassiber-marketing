"""Bake the inclined Coinjoin disk once so scrolling never integrates light rays.

Nonrotating Schwarzschild geometry, distant observer, a geometrically thin disk.
Units are Schwarzschild radii. See E. Bruneton (2020), eqs. 8 and 13:
https://arxiv.org/abs/2010.08735
Visual reference: https://svs.gsfc.nasa.gov/13326/
The emitted texture and amber palette are art direction.
"""
from array import array
import math
import random
from pathlib import Path
import struct
import subprocess
import tempfile
import zlib

SIZE = 1536  # Two samples per axis before the final 768 px reconstruction.
EXTENT = 15.5
CRITICAL = math.sqrt(27) / 2
INNER, OUTER = 3.0, 14.5
ANGLE_STEP = math.pi / 512
IMPACT_STEP = 1 / 128
INCLINATION = math.radians(79)
TILT = math.radians(-12)
SIN_I, COS_I = math.sin(INCLINATION), math.cos(INCLINATION)


def trajectory(impact):
    """Integrate u=1/r from infinity in the ray plane, to capture or escape."""
    u, speed = 0.0, 1 / impact
    values = array("f", [u])
    h = ANGLE_STEP

    def acceleration(value):
        return 1.5 * value * value - value

    for _ in range(512 * 4):
        # Fourth-order Runge-Kutta for u'' = 3u²/2 - u.
        k1 = acceleration(u)
        s2 = speed + .5 * h * k1
        k2 = acceleration(u + .5 * h * speed)
        s3 = speed + .5 * h * k2
        k3 = acceleration(u + .5 * h * s2)
        s4 = speed + h * k3
        k4 = acceleration(u + h * s3)
        u += h * (speed + 2 * s2 + 2 * s3 + s4) / 6
        speed += h * (k1 + 2 * k2 + 2 * k3 + k4) / 6
        values.append(u)
        if u <= 0 or u >= 1:
            break
    return values


def smooth(a, b, x):
    t = max(0, min(1, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


# Deterministic gas texture in the emitting plane. Orbital shear winds
# patches into lanes before the rays transport their light to the image.
_rng = random.Random(1971)
_noise = [_rng.random() for _ in range(128 * 128)]


def noise(x, y):
    i, j = math.floor(x), math.floor(y)
    u, v = x - i, y - j
    u, v = u*u*(3-2*u), v*v*(3-2*v)
    row0, row1 = (j % 128)*128, ((j+1) % 128)*128
    a = _noise[row0+i%128]*(1-u) + _noise[row0+(i+1)%128]*u
    b = _noise[row1+i%128]*(1-u) + _noise[row1+(i+1)%128]*u
    return a*(1-v)+b*v


def brightness(r, azimuth, impact_x):
    # Circular geodesic gas observed at infinity. Specific intensity / nu^3
    # is invariant, so the frequency-integrated intensity scales as g^4.
    omega = math.sqrt(.5 / r**3)
    g = math.sqrt(1 - 1.5 / r) / (1 + impact_x * SIN_I * omega)
    power = (1 - math.sqrt(INNER / r)) / r**3
    phase = azimuth + 92 * omega
    x, y = r * math.cos(phase), r * math.sin(phase)
    clouds = noise(.73*x, .73*y)
    strands = noise(2.4*x + 1.8*clouds, 2.4*y - clouds)
    threads = noise(6.8*x + 3*strands, 6.8*y + clouds)
    fine = noise(15*x, 15*y)
    gas = .14 + .80*clouds + .45*strands + .28*threads + .09*fine
    emission = 930 * power * g**4 * gas**2.8
    return 1 - math.exp(-emission**.70)


def pixel(x, y, tracks):
    # Rotate the image about the line of sight. The camera stays above the
    # disk, so the far face reappears above the shadow and its underside below.
    sx = math.cos(TILT) * x + math.sin(TILT) * y
    sy = -math.sin(TILT) * x + math.cos(TILT) * y
    b = math.hypot(sx, sy)
    if b > EXTENT:
        return (0, 0, 0, 0)
    track = tracks[round(b / IMPACT_STEP)]
    phi = math.atan2(COS_I, -SIN_I * sy / max(b, .00001))
    # Back-to-front compositing isn't required for an optically thick disk.
    # A higher-order image appears wherever a ray misses the first crossing.
    for order in range(4):
        angle = phi + order * math.pi
        index = angle / ANGLE_STEP
        k = int(index)
        if k + 1 >= len(track):
            break
        u = track[k] + (index - k) * (track[k + 1] - track[k])
        if not 1 / OUTER < u < 1 / INNER:
            continue
        r = 1 / u
        # The in-plane axes are x and (0,-cos(i),sin(i)).
        azimuth = math.atan2(
            math.cos(angle) * SIN_I - math.sin(angle) * sy / b * COS_I,
            math.sin(angle) * sx / b,
        )
        light = brightness(r, azimuth, sx)
        opacity = 1 - smooth(OUTER * .66, OUTER, r)
        alpha = 1 if b < CRITICAL else opacity
        # Store straight alpha. Captured background rays remain black under
        # a translucent outer edge of the foreground disk.
        gain = opacity / max(alpha, 1.e-9)
        return (
            round(255 * light**.78 * gain),
            round(242 * light**1.78 * gain),
            round(205 * light**3.25 * gain),
            round(255 * alpha),
        )
    return (0, 0, 0, 255 if b < CRITICAL else 0)


def chunk(tag, data):
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data))


def main():
    tracks = [trajectory(max(.001, i * IMPACT_STEP)) for i in range(math.ceil(EXTENT / IMPACT_STEP) + 1)]
    # The critical impact parameter separates captured and escaping rays.
    assert trajectory(CRITICAL * .999)[-1] >= 1
    assert trajectory(CRITICAL * 1.001)[-1] <= 0
    data = bytearray()
    for row in range(SIZE):
        data.append(0)
        y = EXTENT * (1 - 2 * (row + .5) / SIZE)
        for column in range(SIZE):
            x = EXTENT * (2 * (column + .5) / SIZE - 1)
            data.extend(pixel(x, y, tracks))
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", SIZE, SIZE, 8, 6, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(data)) + chunk(b"IEND", b"")
    out = Path(__file__).resolve().parents[1] / "public" / "sof-black-hole.webp"
    with tempfile.NamedTemporaryFile(suffix=".png") as source:
        source.write(png)
        source.flush()
        subprocess.run(["cwebp", "-quiet", "-resize", "768", "768", "-q", "92", "-alpha_q", "94", source.name, "-o", str(out)], check=True)


if __name__ == "__main__":
    main()
