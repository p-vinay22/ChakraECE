package lab;

import java.util.*;

class Check {
  public static void main(String[] args) throws Exception {
    for (int n : new int[] {0, 1, 256, 65536}) {
      byte[] a = new byte[n];
      new Random(4).nextBytes(a);
      byte[] w = Modem.pack("sample.bin", a);
      Modem m = new Modem();
      assert Arrays.equals(a, m.unpack(w));
      assert m.name.equals("sample.bin");
      Arrays.fill(w, 44, 76, (byte) 0);
      assert Arrays.equals(a, m.unpack(w));
      assert m.fixed == 1;
      Arrays.fill(w, 76, 108, (byte) 0);
      try {
        m.unpack(w);
        throw new AssertionError();
      } catch (java.io.IOException ok) {
      }
    }
    assert Survey.valid(Integer.MAX_VALUE) == 0;
    assert Survey.valid(-99) == -99;
    assert Survey.color(-111) != Survey.color(-110);
    assert Math.abs(Survey.east(1, 0, 60) - 55660) < .01;
    int[][] f = {{0}, {0xffffff}};
    assert Survey.grade(-110).equals("Moderate")
        && Survey.grade(-95).equals("Strong")
        && Survey.grade(0).equals("Unavailable")
        && Survey.grade(-111).equals("Weak");
    assert Fusion.fuse(f, 0, 1, 3) == 0xffffff && Fusion.fuse(f, 0, 1, 4) == 0;
    assert Fusion.fuse(f, 0, 1, 0) == 0xff808080;
    assert Fusion.fuse(new int[][] {{0}, {0x808080}}, 0, 1, 1) == 0xff7f7f7f;
    int[][] g = new int[2][9];
    g[0][4] = 0xffffff;
    assert Fusion.fuse(g, 4, 3, 2) == 0xffffffff;
    assert Fusion.tone(0xffffff, 2, 5) == 0xffffffff;
    System.out.println("Audio, signal and fusion tests passed");
  }
}
