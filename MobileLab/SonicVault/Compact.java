package lab;

import java.io.*;
import java.nio.*;
import java.util.zip.CRC32;

// One signed byte per quiet mono sample, with a protected name and payload.
class Compact {
  static final int MAX = 128 * 1024 * 1024;

  static byte[] header(int size) {
    return ByteBuffer.allocate(44)
        .order(ByteOrder.LITTLE_ENDIAN)
        .putInt(0x46464952)
        .putInt(size + 36)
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
        .putInt(size)
        .array();
  }

  static void samples(OutputStream out, byte[] a, int n, byte[] buf) throws IOException {
    for (int i = 0; i < n; i++) {
      buf[2 * i] = (byte) (a[i] << 5);
      buf[2 * i + 1] = (byte) (a[i] >> 3);
    }
    out.write(buf, 0, n * 2);
  }

  static void pack(String name, InputStream in, File file) throws IOException {
    byte[] n = name.getBytes("UTF-8");
    if (n.length > 255) throw new IOException("Shorten the file name to 255 bytes.");
    byte[] prefix =
        ByteBuffer.allocate(5 + n.length).putInt(0x53563221).put((byte) n.length).put(n).array();
    CRC32 crc = new CRC32();
    byte[] a = new byte[32768], buf = new byte[a.length * 2];
    int total = 0;
    try (OutputStream o = new BufferedOutputStream(new FileOutputStream(file))) {
      o.write(header(0));
      samples(o, prefix, prefix.length, buf);
      crc.update(prefix);
      int k;
      while ((k = in.read(a)) != -1) {
        total += k;
        if (total > MAX) throw new IOException("Over 128 MiB. Choose a smaller file.");
        crc.update(a, 0, k);
        samples(o, a, k, buf);
      }
      samples(o, ByteBuffer.allocate(4).putInt((int) crc.getValue()).array(), 4, buf);
    }
    try (RandomAccessFile r = new RandomAccessFile(file, "rw")) {
      r.write(header((int) r.length() - 44));
    }
  }

  static void read(DataInputStream in, byte[] a, int n, byte[] buf) throws IOException {
    in.readFully(buf, 0, n * 2);
    for (int i = 0; i < n; i++) {
      int x = (buf[2 * i] & 255) | (buf[2 * i + 1] << 8);
      a[i] = (byte) (x >> 5);
      if (x != (a[i] << 5)) throw new IOException("Audio changed. Use the original WAV.");
    }
  }

  static String unpack(InputStream input, OutputStream out) throws IOException {
    DataInputStream in = new DataInputStream(new BufferedInputStream(input));
    byte[] h = new byte[44];
    in.readFully(h);
    int size = ByteBuffer.wrap(h).order(ByteOrder.LITTLE_ENDIAN).getInt(40);
    if (size < 18
        || size > 2 * (MAX + 264)
        || size % 2 != 0
        || !java.util.Arrays.equals(h, header(size)))
      throw new IOException("Choose a SonicVault WAV.");
    byte[] a = new byte[32768], buf = new byte[65536];
    CRC32 crc = new CRC32();
    read(in, a, 5, buf);
    crc.update(a, 0, 5);
    if (ByteBuffer.wrap(a).getInt() != 0x53563221) throw new IOException("Unknown vault format.");
    int n = a[4] & 255, left = size / 2 - 9 - n;
    if (left < 0 || left > MAX) throw new IOException("Invalid length");
    read(in, a, n, buf);
    crc.update(a, 0, n);
    String name = new String(a, 0, n, "UTF-8").replaceAll("[^a-zA-Z0-9._ -]", "_");
    while (left > 0) {
      int k = Math.min(a.length, left);
      read(in, a, k, buf);
      crc.update(a, 0, k);
      out.write(a, 0, k);
      left -= k;
    }
    read(in, a, 4, buf);
    if (in.read() != -1 || ByteBuffer.wrap(a).getInt() != (int) crc.getValue())
      throw new IOException("Integrity check failed. Use the original WAV.");
    return name;
  }
}
