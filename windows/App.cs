// KiteStudio as a Windows app: one window on the local server (../server.py). It starts the server when none runs,
// brings it back when it stops, and ends it on quit. A render that is running goes on after quit.
// KiteStudio.exe <folder> opens that project, in the window that is there already or in a new one, and comes back at once.
// KITESTUDIO_PORT, KITESTUDIO_APP and KITESTUDIO_ANSWER (a file with the answer to a question) are for tests.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Pipes;
using System.Linq;
using System.Net.Http;
using System.Runtime.InteropServices;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Win32;

static class Program
{
    public const string Name = "KiteStudio";
    public static readonly string Port = Environment.GetEnvironmentVariable("KITESTUDIO_PORT") ?? "4370";
    public static string Channel => $"{Name}-{Port}-{Process.GetCurrentProcess().SessionId}";

    [STAThread]
    static void Main(string[] args)
    {
        var stay = args.Contains("--stay");
        // "C:\folder\" arrives as C:\folder" because of the last backslash
        var folder = args.FirstOrDefault(a => a != "--stay")?.Trim('"', ' ');
        if (!string.IsNullOrEmpty(folder)) try { folder = Path.GetFullPath(folder); } catch (Exception) { }
        for (var n = 0; n < 20; n++)
        {
            using (var one = new Mutex(true, $"{Name}-{Port}", out var first))
            {
                if (first)
                {
                    if (folder != null && !stay)
                    {
                        // whoever typed the command does not have to wait until the window is closed
                        one.ReleaseMutex();
                        one.Dispose();
                        Process.Start(new ProcessStartInfo(Application.ExecutablePath, $"\"{folder.TrimEnd('\\')}\" --stay") { UseShellExecute = true });
                        return;
                    }
                    Native.SetCurrentProcessExplicitAppUserModelID("KiteStudio.Editor");   // the same as in setup.iss: one button in the taskbar, with our icon
                    Application.EnableVisualStyles();
                    Application.SetCompatibleTextRenderingDefault(false);
                    Application.Run(new App(folder));
                    return;
                }
            }
            if (Tell(folder ?? "")) return;
            Thread.Sleep(500);                                                    // that one is just closing
        }
    }

    static bool Tell(string folder)
    {
        try
        {
            using (var p = new NamedPipeClientStream(".", Channel, PipeDirection.Out))
            {
                p.Connect(1000);
                Native.AllowSetForegroundWindow(-1);                              // else Windows only lets its button blink
                using (var w = new StreamWriter(p)) w.WriteLine(folder);
                return true;
            }
        }
        catch (Exception e) when (e is TimeoutException || e is IOException || e is UnauthorizedAccessException) { return false; }
    }
}

sealed class App : Form
{
    // 127.0.0.1 and not localhost: Windows tries another address first for that name, and waits two seconds for it
    static readonly string Base = $"http://127.0.0.1:{Program.Port}";
    static readonly string Here = AppDomain.CurrentDomain.BaseDirectory;
    static readonly string Home = Environment.GetEnvironmentVariable("KITESTUDIO_APP") ?? Path.Combine(Here, "app");
    static readonly string Data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), Program.Name);
    static readonly string LogFile = Path.Combine(Data, "KiteStudio.log"), PlaceFile = Path.Combine(Data, "window.txt"), ServerFile = Path.Combine(Data, $"server-{Program.Port}.txt");
    readonly HttpClient net = new HttpClient(new HttpClientHandler { UseProxy = false }) { Timeout = TimeSpan.FromSeconds(4) };
    readonly System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer { Interval = 2000 };
    readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
    readonly bool dark = (Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize", "AppsUseLightTheme", 1) as int?) == 0;
    WebView2 web;
    Process server;
    List<DateTime> starts = new List<DateTime>();
    TaskCompletionSource<bool> saved;
    bool loaded, checking, quitting, done, ready, full;
    int misses;
    string wanted;                                                                // a folder to open, as soon as the page can do it
    FormWindowState before;

    public App(string folder)
    {
        wanted = folder;
        Directory.CreateDirectory(Data);
        Text = Program.Name;
        using (var s = GetType().Assembly.GetManifestResourceStream("icon.ico")) Icon = new Icon(s);
        BackColor = dark ? Color.FromArgb(9, 19, 33) : Color.FromArgb(244, 247, 251);
        AutoScaleMode = AutoScaleMode.None;
        StartPosition = FormStartPosition.Manual;
        Place();
        timer.Tick += (s, e) => Check();
    }

    // ---- the window
    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        var on = dark ? 1 : 0;
        Native.DwmSetWindowAttribute(Handle, 20, ref on, 4);                      // a dark title bar
    }
    void Place()
    {
        float k; using (var g = CreateGraphics()) k = g.DpiX / 96f;
        Rectangle r = Rectangle.Empty; var big = false;
        try { var q = File.ReadAllText(PlaceFile).Split(' ').Select(int.Parse).ToArray(); r = new Rectangle(q[0], q[1], q[2], q[3]); big = q[4] == 1; }
        catch (Exception e) when (e is IOException || e is FormatException || e is IndexOutOfRangeException || e is OverflowException || e is UnauthorizedAccessException) { }
        if (!Screen.AllScreens.Any(s => { var i = Rectangle.Intersect(s.WorkingArea, r); return i.Width > 200 && i.Height > 100; }))
        {
            var a = Screen.PrimaryScreen.WorkingArea;
            var z = new Size(Math.Min(a.Width, (int)(1440 * k)), Math.Min(a.Height, (int)(900 * k)));
            r = new Rectangle(a.X + (a.Width - z.Width) / 2, a.Y + (a.Height - z.Height) / 2, z.Width, z.Height);
            big = z == a.Size;
        }
        var w = Screen.FromRectangle(r).WorkingArea;
        MinimumSize = new Size(Math.Min(w.Width, (int)(1000 * k)), Math.Min(w.Height, (int)(640 * k)));
        Bounds = r;
        if (big) WindowState = FormWindowState.Maximized;
    }
    void KeepPlace()
    {
        if (full) Full();
        var r = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
        try { File.WriteAllText(PlaceFile, $"{r.X} {r.Y} {r.Width} {r.Height} {(WindowState == FormWindowState.Maximized ? 1 : 0)}"); }
        catch (Exception e) when (e is IOException || e is UnauthorizedAccessException) { }
    }
    void Full()
    {
        if (!full) before = WindowState;
        full = !full;
        SuspendLayout();
        WindowState = FormWindowState.Normal;                                     // else the taskbar stays in front of it
        FormBorderStyle = full ? FormBorderStyle.None : FormBorderStyle.Sizable;
        WindowState = full ? FormWindowState.Maximized : before;
        ResumeLayout();
    }
    void Front()
    {
        if (WindowState == FormWindowState.Minimized) Native.ShowWindow(Handle, 9);
        Activate();
        Native.SetForegroundWindow(Handle);
    }

    protected override async void OnShown(EventArgs e)
    {
        base.OnShown(e);
        new Thread(Listen) { IsBackground = true }.Start();
        if (!await Browser()) return;
        Check();
        timer.Start();
    }

    /// Windows brings the part that shows pages (WebView2). On some older ones it is missing
    async Task<bool> Browser()
    {
        try
        {
            web = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = BackColor };
            Controls.Add(web);
            // the player starts by a key or a button of our own, and goes on when another window is in front
            var o = new CoreWebView2EnvironmentOptions("--autoplay-policy=no-user-gesture-required --disable-backgrounding-occluded-windows");
            await web.EnsureCoreWebView2Async(await CoreWebView2Environment.CreateAsync(null, Path.Combine(Data, "WebView"), o));
        }
        catch (WebView2RuntimeNotFoundException)
        {
            done = true;
            if (MessageBox.Show(this, "KiteStudio shows its pages with Microsoft Edge WebView2, and that is not on this computer.\n\nIt is free and comes from Microsoft. Open its page now? Install the \"Evergreen Bootstrapper\", then open KiteStudio again.", "One part of Windows is missing", MessageBoxButtons.YesNo, MessageBoxIcon.Information) == DialogResult.Yes)
                Out("https://developer.microsoft.com/microsoft-edge/webview2/#download");
            Close();
            return false;
        }
        catch (Exception e)
        {
            done = true;
            MessageBox.Show(this, e.Message, "KiteStudio could not start", MessageBoxButtons.OK, MessageBoxIcon.Error);
            Close();
            return false;
        }
        var c = web.CoreWebView2;
        var s = c.Settings;
        s.AreBrowserAcceleratorKeysEnabled = s.AreDevToolsEnabled = s.IsStatusBarEnabled = s.IsZoomControlEnabled = s.IsPinchZoomEnabled = false;
        s.IsSwipeNavigationEnabled = s.IsGeneralAutofillEnabled = s.IsPasswordAutosaveEnabled = false;
        c.ContextMenuRequested += (_, e) => { if (!e.ContextMenuTarget.IsEditable) e.Handled = true; };
        c.WebMessageReceived += (_, e) => { if (Ours(e.Source) || e.Source.StartsWith("about:") || e.Source.StartsWith("data:")) { string m; try { m = e.TryGetWebMessageAsString(); } catch (ArgumentException) { return; } BeginInvoke((Action)(() => Said(m))); } };
        c.NewWindowRequested += (_, e) => { e.Handled = true; Out(e.Uri); };
        c.NavigationStarting += (_, e) =>
        {
            ready = false;
            if (Ours(e.Uri) || e.Uri.StartsWith("about:") || e.Uri.StartsWith("data:")) return;
            e.Cancel = true;
            if (e.IsUserInitiated) Out(e.Uri);
        };
        c.NavigationCompleted += (_, e) =>
        {
            if (!Ours(c.Source)) return;
            if (!e.IsSuccess && e.WebErrorStatus != CoreWebView2WebErrorStatus.OperationCanceled) { loaded = false; return; }
            ready = true;
            OpenWanted();
        };
        c.ProcessFailed += (_, e) => BeginInvoke((Action)(async () =>
        {
            loaded = ready = false;
            if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.BrowserProcessExited)
            {
                Controls.Remove(web);
                web.Dispose();
                if (!await Browser()) return;
            }
            else if (e.ProcessFailedKind != CoreWebView2ProcessFailedKind.RenderProcessExited) { loaded = ready = true; return; }
            Check();
        }));
        web.KeyDown += (_, e) =>
        {
            if (e.KeyCode == Keys.F5 || e.Control && e.KeyCode == Keys.R) { if (loaded) web.Reload(); }
            else if (e.KeyCode == Keys.F11) { if (!quitting) Full(); }
            else if (e.KeyCode == Keys.F1) Out("https://github.com/Abir-Molla/kitestudio-editor/blob/main/docs/GUIDE.md");
            else if (e.Control && (e.KeyCode == Keys.Oemplus || e.KeyCode == Keys.Add)) web.ZoomFactor = Math.Min(2, web.ZoomFactor + .1);
            else if (e.Control && (e.KeyCode == Keys.OemMinus || e.KeyCode == Keys.Subtract)) web.ZoomFactor = Math.Max(.6, web.ZoomFactor - .1);
            else if (e.Control && (e.KeyCode == Keys.D0 || e.KeyCode == Keys.NumPad0)) web.ZoomFactor = 1;
            else return;
            e.Handled = true;
        };
        Page("Opening KiteStudio", "", false);
        return true;
    }
    static bool Ours(string u) => u.StartsWith(Base + "/", StringComparison.OrdinalIgnoreCase);
    static void Out(string u)
    {
        if (!u.StartsWith("https://") && !u.StartsWith("http://")) return;
        try { Process.Start(new ProcessStartInfo(u) { UseShellExecute = true }); } catch (System.ComponentModel.Win32Exception) { }
    }

    // ---- a project from outside: KiteStudio.exe <folder>, or a folder dropped on the icon
    void Listen()
    {
        while (true)
        {
            try
            {
                using (var p = new NamedPipeServerStream(Program.Channel, PipeDirection.In, 1))
                {
                    p.WaitForConnection();
                    string f; using (var r = new StreamReader(p)) f = r.ReadLine();
                    BeginInvoke((Action)(() => { if (!string.IsNullOrEmpty(f)) wanted = f; Front(); OpenWanted(); }));
                }
            }
            catch (IOException) { Thread.Sleep(200); }
            catch (InvalidOperationException) { return; }                         // the window is gone
        }
    }
    void OpenWanted()
    {
        if (!ready || wanted == null) return;
        Run($"openPath({json.Serialize(wanted)})");
        wanted = null;
    }
    async void Run(string js) { try { await web.ExecuteScriptAsync(js); } catch (Exception e) when (e is COMException || e is InvalidOperationException) { } }

    // ---- the server
    async Task<string> Get(string path)
    {
        try { using (var r = await net.GetAsync(Base + path)) return r.IsSuccessStatusCode ? await r.Content.ReadAsStringAsync() : null; }
        catch (Exception e) when (e is HttpRequestException || e is TaskCanceledException) { return null; }
    }
    async void Check()
    {
        if (quitting || checking) return;
        checking = true;
        var there = await Get("/web/kit.js") != null;
        checking = false;
        if (quitting || IsDisposed) return;
        if (there) { misses = 0; if (!loaded) { loaded = true; web.CoreWebView2.Navigate(Base + "/"); } return; }
        misses++;
        if (!loaded || misses > 1) StartServer();
    }
    void StartServer()
    {
        if (server != null && !server.HasExited) return;                          // starting, or busy
        starts = starts.Where(t => t > DateTime.UtcNow.AddMinutes(-1)).ToList();
        if (starts.Count >= 3) { timer.Stop(); loaded = false; Page("KiteStudio could not start", Tail(), true); return; }
        starts.Add(DateTime.UtcNow);
        var own = Path.Combine(Here, "python", "python.exe");
        // -B: write nothing into the app. -E -s: no settings and parts of another Python on this computer
        var p = new ProcessStartInfo(File.Exists(own) ? own : "python.exe", $"-B -E -s -X utf8 \"{Path.Combine(Home, "server.py")}\" {Program.Port}")
        {
            UseShellExecute = false, CreateNoWindow = true, WorkingDirectory = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile)
        };
        p.EnvironmentVariables["KITESTUDIO_LOG"] = LogFile;
        try
        {
            File.WriteAllText(LogFile, "");
            server = Process.Start(p);
            File.WriteAllText(ServerFile, $"{server.Id} {server.StartTime.Ticks}");
        }
        catch (Exception e) when (e is IOException || e is UnauthorizedAccessException || e is System.ComponentModel.Win32Exception || e is InvalidOperationException)
        {
            try { File.WriteAllText(LogFile, e.Message); } catch (IOException) { }
        }
    }
    static string Tail()
    {
        try
        {
            using (var r = new StreamReader(new FileStream(LogFile, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))) { var t = r.ReadToEnd(); return t.Substring(Math.Max(0, t.Length - 700)); }
        }
        catch (IOException) { return ""; }
    }
    /// the server this app started, also one it left running for a render when it was closed last time
    Process OwnServer()
    {
        if (server != null && !server.HasExited) return server;
        try
        {
            var q = File.ReadAllText(ServerFile).Split(' ');
            var p = Process.GetProcessById(int.Parse(q[0]));
            return p.StartTime.Ticks == long.Parse(q[1]) ? p : null;
        }
        catch (Exception) { return null; }                                        // none, or a number that belongs to another program now
    }

    // ---- close: save first, let a render go on
    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        base.OnFormClosing(e);
        if (done || e.CloseReason == CloseReason.WindowsShutDown) { if (web?.CoreWebView2 != null) KeepPlace(); return; }
        e.Cancel = true;
        if (!quitting) Quit();
    }
    async void Quit()
    {
        quitting = true;
        if (!await Save() && !Ask("Your last change is not saved", "It could not be written to the project. If you close KiteStudio now, that change is lost.")) { quitting = false; return; }
        var jobs = new List<IDictionary<string, object>>();
        var d = await Get("/api/jobs");
        if (d != null)
            foreach (var p in ((IDictionary<string, object>)json.DeserializeObject(d))["jobs"] as IEnumerable ?? new object[0])
                if (p is IDictionary<string, object> j && ("wait" == j["st"] as string || "run" == j["st"] as string)) jobs.Add(j);
        // no answer is not "no jobs". A server this window only just started has none
        if (d == null && (loaded || server == null) && OwnServer() != null && !Ask("KiteStudio is busy and does not answer", "A video may still be rendering. If you close KiteStudio now, that render ends without a new file.")) { quitting = false; return; }
        if (jobs.Count > 0)
        {
            if (!Ask(jobs.Any(j => j["kind"] as string == "render") ? "A video is still rendering" : "A job is still running", "You can close KiteStudio. It goes on in the background, and the result is here when you open the app again.")) { quitting = false; return; }
        }
        else try { OwnServer()?.Kill(); } catch (Exception e) when (e is InvalidOperationException || e is System.ComponentModel.Win32Exception) { }
        done = true;
        timer.Stop();
        Close();
    }
    async Task<bool> Save()
    {
        if (!ready) return true;
        saved = new TaskCompletionSource<bool>();
        Run("(async()=>{let r=true;try{r=!E||typeof flush!=='function'||await flush()!==false}catch(e){}chrome.webview.postMessage('saved '+r)})()");
        return await Task.WhenAny(saved.Task, Task.Delay(5000)) == saved.Task && saved.Task.Result;
    }
    bool Ask(string title, string text)
    {
        var t = Environment.GetEnvironmentVariable("KITESTUDIO_ANSWER");
        if (t != null) { File.WriteAllText(t + ".asked", title + "\n"); return File.Exists(t) && File.ReadAllText(t).StartsWith("quit"); }
        return MessageBox.Show(this, text + "\n\nClose it now?", title, MessageBoxButtons.YesNo, MessageBoxIcon.Question, MessageBoxDefaultButton.Button2) == DialogResult.Yes;
    }

    // ---- the page
    void Page(string title, string more, bool retry)
    {
        var esc = more.Replace("&", "&amp;").Replace("<", "&lt;");
        web.NavigateToString($@"<!doctype html><meta charset=""utf-8""><style>:root{{color-scheme:light dark}}body{{margin:0;height:100vh;display:grid;place-content:center;justify-items:center;gap:14px;font:14px 'Segoe UI',sans-serif;background:light-dark(#F4F7FB,#091321);color:light-dark(#111827,#E8EEF7)}}
h1{{font-size:17px;margin:0}}pre{{max-width:680px;white-space:pre-wrap;font-size:12px;opacity:.75;margin:0}}button{{font:inherit;font-weight:700;padding:8px 16px;border:0;border-radius:8px;background:#1E6BFF;color:#fff}}</style>
<h1>{title}</h1>{(esc == "" ? "" : $"<pre>{esc}</pre>")}{(retry ? "<button onclick=\"chrome.webview.postMessage('retry')\">Try again</button>" : "")}");
    }
    void Said(string m)
    {
        if (m == "retry") { starts.Clear(); Page("Opening KiteStudio", "", false); Check(); timer.Start(); }
        else if (m == "folder") Pick();
        else if (m == "done" && ActiveForm != this) Native.Flash(Handle);         // a render ended while another app was in front
        else if (m.StartsWith("saved ")) saved?.TrySetResult(m == "saved true");
    }
    /// the folder with the projects, from a real dialog
    void Pick()
    {
        var d = (Native.IFileDialog)new Native.FileOpenDialog();
        d.GetOptions(out var o);
        d.SetOptions(o | 0x20 | 0x40);                                            // folders, and only real ones
        d.SetTitle("Choose the folder your HyperFrames projects are in");
        d.SetOkButtonLabel("Choose");
        if (d.Show(Handle) != 0) return;
        d.GetResult(out var i);
        i.GetDisplayName(0x80058000, out var f);
        Run($"pickedFolder({json.Serialize(f)})");
    }
}

static class Native
{
    [DllImport("user32.dll")] public static extern bool AllowSetForegroundWindow(int pid);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr w);
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr w, int how);
    [DllImport("shell32.dll")] public static extern int SetCurrentProcessExplicitAppUserModelID([MarshalAs(UnmanagedType.LPWStr)] string id);
    [DllImport("dwmapi.dll")] public static extern int DwmSetWindowAttribute(IntPtr w, int what, ref int v, int size);
    [DllImport("user32.dll")] static extern bool FlashWindowEx(ref FlashInfo i);
    [StructLayout(LayoutKind.Sequential)] struct FlashInfo { public uint size; public IntPtr w; public uint flags, count, time; }
    /// the button in the taskbar is marked until the window is in front again
    public static void Flash(IntPtr w) { var i = new FlashInfo { w = w, flags = 2 | 12, count = 3 }; i.size = (uint)Marshal.SizeOf(i); FlashWindowEx(ref i); }

    [ComImport, Guid("DC1C5A9C-E88A-4dde-A5A1-60F82A20AEF7")] public class FileOpenDialog { }
    [ComImport, Guid("42f85136-db7e-439c-85f1-e4075d135fc8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IFileDialog
    {
        [PreserveSig] int Show(IntPtr owner);
        void SetFileTypes(uint n, IntPtr l); void SetFileTypeIndex(uint i); void GetFileTypeIndex(out uint i);
        void Advise(IntPtr e, out uint cookie); void Unadvise(uint cookie);
        void SetOptions(uint o); void GetOptions(out uint o);
        void SetDefaultFolder(IShellItem i); void SetFolder(IShellItem i); void GetFolder(out IShellItem i); void GetCurrentSelection(out IShellItem i);
        void SetFileName([MarshalAs(UnmanagedType.LPWStr)] string s); void GetFileName([MarshalAs(UnmanagedType.LPWStr)] out string s);
        void SetTitle([MarshalAs(UnmanagedType.LPWStr)] string s); void SetOkButtonLabel([MarshalAs(UnmanagedType.LPWStr)] string s);
        void SetFileNameLabel([MarshalAs(UnmanagedType.LPWStr)] string s); void GetResult(out IShellItem i);
    }
    [ComImport, Guid("43826D1E-E718-42EE-BC55-A1E261C37BFE"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IShellItem
    {
        void BindToHandler(IntPtr c, ref Guid h, ref Guid i, out IntPtr o); void GetParent(out IShellItem i);
        void GetDisplayName(uint kind, [MarshalAs(UnmanagedType.LPWStr)] out string s);
    }
}
