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
  Bitmap first, base;
  int[][] frames;
  Spinner modes;
  SeekBar[] sliders = new SeekBar[5];
  TextView[] captions = new TextView[5];
  String[] names = {"Exposure", "Contrast", "Saturation", "Warmth", "Tint"};
  Preview view;
  SeekBar split;
  TextView info;
  int[][] looks = {
    {0, 0, 0, 0, 0},
    {10, 20, 36, 8, 0},
    {5, 24, -100, 0, 0},
    {12, 8, 12, 45, 4},
    {-6, 18, -14, -38, 6},
    {20, -22, -24, 16, 10}
  };
  String[] titles = {"Natural", "Vivid", "Monochrome", "Golden hour", "Cool night", "Soft film"};
  boolean loading;
  Paint filter = new Paint(Paint.FILTER_BITMAP_FLAG);

  class Preview extends android.view.View {
    Preview() {
      super(Main.this);
    }

    protected void onDraw(Canvas c) {
      int w = getWidth(), h = getHeight();
      Paint p = new Paint(3);
      p.setTextSize(dp(13));
      p.setColor(ink);
      if (first == null) {
        c.drawText("Open a photo to preview your edits", dp(18), h / 2, p);
        return;
      }
      float k = Math.min((float) w / first.getWidth(), (float) h / first.getHeight()),
          x = (w - first.getWidth() * k) / 2,
          y = (h - first.getHeight() * k) / 2;
      RectF area = new RectF(x, y, w - x, h - y);
      float line = x + area.width() * split.getProgress() / 100f;
      c.save();
      c.clipRect(0, 0, line, h);
      c.drawBitmap(first, null, area, p);
      c.restore();
      c.save();
      c.clipRect(line, 0, w, h);
      c.drawBitmap(base, null, area, filter);
      c.restore();
      p.setColor(accent);
      p.setStrokeWidth(dp(2));
      c.drawLine(line, y, line, h - y, p);
    }
  }

  public void onCreate(Bundle b) {
    super.onCreate(b);
    screen(
        "03   •   IMAGING",
        "PixelForge",
        "Edit one photo or blend 2–6 photos of the same scene.",
        0xffffbc79);
    // Keep the comparison visible while scrolling through adjustment controls.
    ScrollView scroll = (ScrollView) root.getParent();
    android.view.ViewGroup holder = (android.view.ViewGroup) scroll.getParent();
    holder.removeView(scroll);
    LinearLayout all = new LinearLayout(this);
    all.setOrientation(1);
    all.setBackgroundColor(0xff081325);
    scroll.setOnApplyWindowInsetsListener(null);
    scroll.setPadding(0, 0, 0, 0);
    all.setOnApplyWindowInsetsListener(
        (v, i) -> {
          Insets z =
              i.getInsets(
                  android.view.WindowInsets.Type.systemBars()
                      | android.view.WindowInsets.Type.displayCutout());
          v.setPadding(z.left, z.top, z.right, z.bottom);
          return i;
        });
    view = new Preview();
    view.setBackgroundColor(0xff101f36);
    all.addView(view, -1, Math.min(dp(310), getResources().getDisplayMetrics().heightPixels / 3));
    info = new TextView(this);
    info.setTextColor(accent);
    info.setGravity(17);
    info.setTextSize(14);
    all.addView(info, -1, dp(30));
    split = new SeekBar(this);
    split.setMax(100);
    split.setProgress(50);
    split.setContentDescription("Original on left, edited on right");
    all.addView(split, -1, dp(44));
    split.setOnSeekBarChangeListener(
        new Listener() {
          public void onProgressChanged(SeekBar s, int v, boolean u) {
            update();
          }
        });
    all.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));
    setContentView(all);
    say("Try Vivid, then drag the divider above.");
    primary(
        "Choose photos",
        () -> {
          if (!busy) pick("image/*", 1, true);
        });
    action("Open camera", this::camera);
    action(
        "Choose look • 6 presets",
        () ->
            new android.app.AlertDialog.Builder(this)
                .setTitle("Replace current adjustments")
                .setItems(titles, (d, i) -> preset(i))
                .show());
    action(
        "Reset to original",
        () -> {
          if (first != null) base = first;
          preset(0);
        });
    label("ADJUSTMENTS", 13, accent);
    for (int i = 0; i < 5; i++) {
      captions[i] = label("", 15, ink);
      SeekBar s = sliders[i] = new SeekBar(this);
      s.setMax(200);
      s.setProgress(100);
      s.setContentDescription(names[i]);
      add(s, 44);
      s.setOnSeekBarChangeListener(
          new Listener() {
            public void onProgressChanged(SeekBar s, int p, boolean u) {
              if (!loading) {
                if (split.getProgress() == 100) split.setProgress(50);
                update();
              }
            }
          });
    }
    primary("Save edited JPEG", () -> export(false));
    action("Save edited PNG", () -> export(true));
    label("STACKING   /   2–6 PHOTOS", 13, accent);
    label(
        "Select matching photos together. Hold the phone still between shots. Camera originals stay"
            + " in your gallery.",
        14,
        muted);
    modes = new Spinner(this);
    modes.setAdapter(
        new ArrayAdapter<String>(
            this,
            android.R.layout.simple_spinner_dropdown_item,
            new String[] {
              "Average · reduce noise",
              "Exposure blend",
              "Focus blend",
              "Lighten · bright trails",
              "Darken · dark trails"
            }));
    add(modes, 48);
    action("Blend selected photos", this::process);
    label(
        "The slider only changes the preview. Export saves the entire edited image, up to 1600 px"
            + " on the long side.",
        14,
        muted);
    if (b != null) capture = b.getParcelable("shot");
    update();
  }

  abstract class Listener implements SeekBar.OnSeekBarChangeListener {
    public void onStartTrackingTouch(SeekBar s) {}

    public void onStopTrackingTouch(SeekBar s) {}
  }

  void preset(int which) {
    loading = true;
    for (int i = 0; i < 5; i++) sliders[i].setProgress(100 + looks[which][i]);
    loading = false;
    split.setProgress(50);
    update();
  }

  void update() {
    if (sliders[4] == null) return;
    int[] v = new int[5];
    boolean changed = base != first;
    for (int i = 0; i < 5; i++) {
      v[i] = sliders[i].getProgress() - 100;
      changed |= v[i] != 0;
      captions[i].setText(names[i] + "    " + (i == 0 ? v[i] / 50f + " EV" : String.valueOf(v[i])));
    }
    float gain = (float) Math.pow(2, v[0] / 50.0),
        k = 1 + v[1] / 100f,
        t = 128 * (1 - k),
        warm = v[3] * .45f;
    ColorMatrix m = new ColorMatrix();
    m.setSaturation(1 + v[2] / 100f);
    float a = gain * k;
    m.postConcat(
        new ColorMatrix(
            new float[] {
              a, 0, 0, 0, t + warm, 0, a, 0, 0, t - v[4] * .4f, 0, 0, a, 0, t - warm, 0, 0, 0, 1, 0
            }));
    filter.setColorFilter(new ColorMatrixColorFilter(m));
    int pos = split.getProgress();
    info.setText(
        first == null
            ? "PixelForge   /   Compare"
            : !changed
                ? "No edits yet • try a preset"
                : pos == 0
                    ? "Edited only"
                    : pos == 100
                        ? "Original only"
                        : "Original   " + pos + "%      |      Edited   " + (100 - pos) + "%");
    view.invalidate();
  }

  void export(boolean png) {
    if (base == null || busy) {
      say("Choose a photo and wait for processing.");
      return;
    }
    Bitmap src = base;
    Paint paint = new Paint(filter);
    job(
        () -> {
          Bitmap img =
              Bitmap.createBitmap(src.getWidth(), src.getHeight(), Bitmap.Config.ARGB_8888);
          new Canvas(img).drawBitmap(src, 0, 0, paint);
          ByteArrayOutputStream buf = new ByteArrayOutputStream();
          if (!img.compress(png ? Bitmap.CompressFormat.PNG : Bitmap.CompressFormat.JPEG, 95, buf))
            throw new IOException("Export failed");
          img.recycle();
          byte[] bytes = buf.toByteArray();
          runOnUiThread(
              () ->
                  save(
                      bytes,
                      png ? "image/png" : "image/jpeg",
                      png ? "PixelForge.png" : "PixelForge.jpg"));
        });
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

  void process() {
    if (frames == null || busy) {
      say("Choose photos first");
      return;
    }
    if (frames.length < 2) {
      android.widget.Toast.makeText(this, "Select at least two photos together to blend", 1).show();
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
                split.setProgress(50);
                update();
                say("Blend applied");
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
                preset(0);
                say("Ready • choose a look or adjust sliders");
                if (frames.length > 1)
                  say(frames.length + " loaded • choose a mode and tap Process");
              });
        });
  }
}
