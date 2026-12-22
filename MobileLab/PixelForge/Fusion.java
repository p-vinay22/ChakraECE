package lab;

class Fusion {
  static int clip(double v) {
    return Math.max(0, Math.min(255, (int) Math.round(v)));
  }

  static int light(int a) {
    return ((a >> 16 & 255) * 77 + (a >> 8 & 255) * 150 + (a & 255) * 29) >> 8;
  }

  static int sharp(int[] a, int i, int w) {
    return Math.abs(
        4 * light(a[i]) - light(a[i - 1]) - light(a[i + 1]) - light(a[i - w]) - light(a[i + w]));
  }

  static int fuse(int[][] frames, int i, int w, int mode) {
    if (mode == 3 || mode == 4) {
      int best = frames[0][i];
      for (int[] frame : frames)
        if (mode == 3 ? light(frame[i]) > light(best) : light(frame[i]) < light(best))
          best = frame[i];
      return best;
    }
    double red = 0, green = 0, blue = 0, total = 0;
    for (int[] a : frames) {
      int p = a[i];
      double f = 1;
      if (mode == 1) f = 1 + Math.min(light(p), 255 - light(p));
      if (mode == 2 && i >= w && i < a.length - w && i % w != 0 && i % w != w - 1)
        f = 1 + sharp(a, i, w) * sharp(a, i, w);
      red += f * (p >> 16 & 255);
      green += f * (p >> 8 & 255);
      blue += f * (p & 255);
      total += f;
    }
    return 0xff000000 | clip(red / total) << 16 | clip(green / total) << 8 | clip(blue / total);
  }

  static int tone(int a, double gain, int warmth) {
    return 0xff000000
        | clip((a >> 16 & 255) * gain + warmth) << 16
        | clip((a >> 8 & 255) * gain) << 8
        | clip((a & 255) * gain - warmth);
  }
}
