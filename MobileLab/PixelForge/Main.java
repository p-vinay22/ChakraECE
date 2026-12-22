package lab;

import android.content.*;
import android.graphics.*;
import android.net.Uri;
import android.os.*;
import android.provider.MediaStore;
import android.widget.*;
import java.io.*;
import java.util.*;

public class Main extends Lab {
  Uri capture;
  ImageView view;
  Bitmap first, output, base;
  int[][] frames;
  TextView values;
  SeekBar exposure, warmth;
  Spinner modes;
  boolean original;

  public void onCreate(Bundle b) {
    super.onCreate(b);
    screen(
        "03   •   IMAGING",
        "PixelForge",
        "Capture a photo or choose up to six matching frames. Hold the camera still for stacking.",
        0xffffbc79);
    say("No images loaded");
    view = new ImageView(this);
    view.setBackground(box(0xff12233b));
    add(view, 245);
    primary("Open camera", this::camera);
    action("Select photos for a stack", () -> pick("image/*", 1, true));
    modes = new Spinner(this);
    modes.setAdapter(
        new ArrayAdapter<String>(
            this,
            android.R.layout.simple_spinner_dropdown_item,
            new String[] {"Average · noise reduction", "Exposure blend", "Focus blend"}));
    add(modes, 48);
    action("Process selected mode", this::process);
    values = label("", 15, muted);
    exposure = slider(200, 100);
    warmth = slider(80, 40);
    update();
    action(
        "Compare original / result",
        () -> {
          if (output != null) {
            original = !original;
            view.setImageBitmap(original ? first : output);
            say(original ? "Original • first frame" : "Processed image");
          }
        });
    primary(
        "Export processed JPEG",
        () -> {
          if (output == null || busy) {
            say("Load a photo and wait for processing.");
            return;
          }
          Bitmap img = output;
          job(
              () -> {
                ByteArrayOutputStream buf = new ByteArrayOutputStream();
                img.compress(Bitmap.CompressFormat.JPEG, 95, buf);
                runOnUiThread(() -> save(buf.toByteArray(), "image/jpeg", "PixelForge.jpg"));
              });
        });
    label(
        "Camera shots stay in your gallery. Select them together to blend. Maximum output edge 1600"
            + " px. Moving subjects may ghost.",
        14,
        muted);
    if (b != null) capture = b.getParcelable("shot");
  }

  protected void onSaveInstanceState(Bundle b) {
    super.onSaveInstanceState(b);
    b.putParcelable("shot", capture);
  }

  void camera() {
    if (busy) return;
    try {
      ContentValues data = new ContentValues();
      data.put("_display_name", "Forge-" + System.currentTimeMillis() + ".jpg");
      data.put("mime_type", "image/jpeg");
      capture = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, data);
      if (capture == null) throw new IOException();
      Intent intent =
          new Intent(MediaStore.ACTION_IMAGE_CAPTURE)
              .putExtra(MediaStore.EXTRA_OUTPUT, capture)
              .addFlags(3);
      intent.setClipData(ClipData.newRawUri("output", capture));
      startActivityForResult(intent, 2);
    } catch (Exception e) {
      cleanup();
      say("Camera unavailable. Select a photo instead.");
    }
  }

  void cleanup() {
    if (capture != null)
      try {
        getContentResolver().delete(capture, null, null);
      } catch (Exception ignored) {
      }
    capture = null;
  }

  SeekBar slider(int max, int pos) {
    SeekBar s = new SeekBar(this);
    s.setMax(max);
    s.setProgress(pos);
    add(s, 40);
    s.setOnSeekBarChangeListener(
        new SeekBar.OnSeekBarChangeListener() {
          public void onProgressChanged(SeekBar s, int p, boolean u) {
            update();
          }

          public void onStartTrackingTouch(SeekBar s) {}

          public void onStopTrackingTouch(SeekBar s) {
            render();
          }
        });
    return s;
  }

  void update() {
    values.setText(
        "Exposure  "
            + (exposure.getProgress() - 100) / 50f
            + " EV     /     Warmth  "
            + (warmth.getProgress() - 40));
  }

  void render() {
    if (base == null) return;
    double g = Math.pow(2, (exposure.getProgress() - 100) / 50.0);
    int t = warmth.getProgress() - 40;
    int w = base.getWidth(), h = base.getHeight();
    int[] a = new int[w * h];
    base.getPixels(a, 0, w, 0, 0, w, h);
    for (int i = 0; i < a.length; i++) a[i] = Fusion.tone(a[i], g, t);
    output = Bitmap.createBitmap(a, w, h, Bitmap.Config.ARGB_8888);
    original = false;
    view.setImageBitmap(output);
    say(frames.length + " frame(s)   •   " + w + " × " + h + "   •   Result");
  }

  void process() {
    if (frames == null || busy) {
      say("Choose photos first");
      return;
    }
    int mode = modes.getSelectedItemPosition();
    int w = first.getWidth(), h = first.getHeight();
    job(
        () -> {
          int[] out = new int[w * h];
          for (int j = 0; j < out.length; j++) out[j] = Fusion.fuse(frames, j, w, mode);
          Bitmap result = Bitmap.createBitmap(out, w, h, Bitmap.Config.ARGB_8888);
          runOnUiThread(
              () -> {
                base = result;
                render();
              });
        });
  }

  protected void onActivityResult(int req, int code, Intent i) {
    super.onActivityResult(req, code, i);
    if (req == 99) return;
    if (code != RESULT_OK) {
      if (req == 2) cleanup();
      return;
    }
    ArrayList<Uri> files = new ArrayList<>();
    if (req == 2) {
      files.add(capture);
      capture = null;
    } else if (i.getClipData() != null) {
      for (int j = 0; j < i.getClipData().getItemCount(); j++)
        files.add(i.getClipData().getItemAt(j).getUri());
    } else files.add(i.getData());
    if (files.size() > 6) {
      say("Select six or fewer photos.");
      return;
    }
    job(
        () -> {
          int[][] stack = new int[files.size()][];
          int w = 0, h = 0;
          for (int j = 0; j < stack.length; j++) {
            Bitmap bmp =
                ImageDecoder.decodeBitmap(
                    ImageDecoder.createSource(getContentResolver(), files.get(j)),
                    (d, info, s) -> {
                      d.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
                      int x = info.getSize().getWidth(), y = info.getSize().getHeight();
                      double k = Math.min(1, 1600.0 / Math.max(x, y));
                      d.setTargetSize(
                          Math.max(1, (int) Math.round(x * k)),
                          Math.max(1, (int) Math.round(y * k)));
                    });
            if (j == 0) {
              w = bmp.getWidth();
              h = bmp.getHeight();
            }
            if (w != bmp.getWidth() || h != bmp.getHeight())
              throw new IOException("Choose matching sizes and orientation");
            stack[j] = new int[w * h];
            bmp.getPixels(stack[j], 0, w, 0, 0, w, h);
            bmp.recycle();
          }
          Bitmap image = Bitmap.createBitmap(stack[0], w, h, Bitmap.Config.ARGB_8888);
          runOnUiThread(
              () -> {
                frames = stack;
                first = base = image;
                render();
                if (frames.length > 1)
                  say(frames.length + " loaded • choose a mode and tap Process");
              });
        });
  }
}
