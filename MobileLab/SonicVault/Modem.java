package lab;

import java.io.*;
import java.nio.*;
import java.util.zip.CRC32;

class Modem {
  static final int LIMIT = 65536;
  static final short[][] tones = new short[4][16];

  static {
    for (int k = 0; k < 4; k++)
      for (int i = 0; i < 16; i++)
        tones[k][i] = (short) Math.round(6000 * Math.sin(Math.PI * (k + 1) * i / 8));
  }

  static int crc(byte[] a, int len) {
    CRC32 c = new CRC32();
    c.update(a, 0, len);
    return (int) c.getValue();
  }

  static byte[] pack(String name, byte[] a) throws IOException {
    byte[] n = name.getBytes("UTF-8");
    if (n.length > 255 || a.length > LIMIT)
      throw new IOException("Use a file up to 64 KiB with a shorter name.");
    ByteBuffer p = ByteBuffer.allocate(a.length + n.length + 9);
    p.putInt(0x53563121).put((byte) n.length).put(n).put(a);
    p.putInt(crc(p.array(), p.position()));
    int len = p.capacity() * 384;
    ByteBuffer w = ByteBuffer.allocate(len + 44).order(ByteOrder.LITTLE_ENDIAN);
    w.putInt(0x46464952)
        .putInt(len + 36)
        .putInt(0x45564157)
        .putInt(0x20746d66)
        .putInt(16)
        .putShort((short) 1)
        .putShort((short) 1)
        .putInt(16000)
        .putInt(32000)
        .putShort((short) 2)
        .putShort((short) 16)
        .putInt(0x61746164)
        .putInt(len);
    for (byte b : p.array())
      for (int shift = 6; shift >= 0; shift -= 2)
        for (int r = 0; r < 3; r++) for (short s : tones[(b >> shift) & 3]) w.putShort(s);
    return w.array();
  }

  String name;
  int fixed;

  byte[] unpack(byte[] wav) throws IOException {
    ByteBuffer w = ByteBuffer.wrap(wav).order(ByteOrder.LITTLE_ENDIAN);
    int len = wav.length - 44;
    if (len < 9 * 384
        || len % 384 != 0
        || len / 384 > LIMIT + 264
        || w.getInt(0) != 0x46464952
        || w.getInt(8) != 0x45564157
        || w.getInt(24) != 16000
        || w.getInt(40) != len) throw new IOException("Choose an original SonicVault WAV.");
    w.position(44);
    byte[] p = new byte[len / 384];
    fixed = 0;
    for (int j = 0; j < p.length; j++)
      for (int d = 0; d < 4; d++) {
        int votes = 0;
        for (int r = 0; r < 3; r++) {
          long best = Long.MIN_VALUE;
          int win = 0;
          for (int k = 0; k < 4; k++) {
            long sum = 0;
            for (int i = 0; i < 16; i++) sum += tones[k][i] * w.getShort(w.position() + 2 * i);
            if (sum > best) {
              best = sum;
              win = k;
            }
          }
          w.position(w.position() + 32);
          votes += 1 << (win * 4);
        }
        int k = 0;
        while (k < 4 && ((votes >> (4 * k)) & 15) < 2) k++;
        if (k == 4) throw new IOException("Unrecoverable symbol");
        if (votes != (3 << (4 * k))) fixed++;
        p[j] = (byte) (p[j] * 4 + k);
      }
    ByteBuffer b = ByteBuffer.wrap(p);
    int n = p[4] & 255;
    if (b.getInt() != 0x53563121
        || n + 9 > p.length
        || p.length - n - 9 > LIMIT
        || crc(p, p.length - 4) != b.getInt(p.length - 4))
      throw new IOException("Integrity check failed");
    name = new String(p, 5, n, "UTF-8").replaceAll("[^a-zA-Z0-9._ -]", "_");
    return java.util.Arrays.copyOfRange(p, 5 + n, p.length - 4);
  }
}
