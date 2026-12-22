package lab;

import java.io.*;
import java.util.*;

class CompactTest {
  public static void main(String[] args) throws Exception {
    File f = File.createTempFile("roundtrip", ".wav");
    try {
      for (int length : new int[] {0, 1, 256, 65537, Compact.MAX}) {
        InputStream src =
            new InputStream() {
              int i;

              public int read() {
                return i == length ? -1 : (i++ & 255);
              }
            };
        Compact.pack("demo.jpg", src, f);
        assert f.length() == 44 + 2L * (length + 17);
        try (FileInputStream input = new FileInputStream(f)) {
          class Compare extends OutputStream {
            int i;

            public void write(int v) {
              assert (v & 255) == (i++ & 255);
            }
          }
          Compare cmp = new Compare();
          String name = Compact.unpack(input, cmp);
          assert name.equals("demo.jpg") && cmp.i == length;
        }
        try (RandomAccessFile r = new RandomAccessFile(f, "rw")) {
          r.seek(f.length() - 2);
          int x = r.read();
          r.seek(f.length() - 2);
          r.write(x ^ 32);
        }
        try (FileInputStream input = new FileInputStream(f)) {
          Compact.unpack(input, OutputStream.nullOutputStream());
          throw new AssertionError("accepted invalid CRC");
        } catch (IOException expected) {
        }
        System.out.println(length + " bytes restored and corruption rejected");
      }
    } finally {
      f.delete();
    }
  }
}
