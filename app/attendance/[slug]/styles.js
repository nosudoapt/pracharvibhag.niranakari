// app/attendance/[slug]/styles.js
// Phone-first styling shared by the event attendance console.
const A = `
:root{color-scheme:light;--brand:#1d4ed8;--brand2:#0e7490;--deep:#1e3a8a;--green:#059669;--greenb:#ecfdf5;--greenl:#a7f3d0;--red:#dc2626;--redb:#fef2f2;--redl:#fecaca;--bg:#eef2f7;--card:#fff;--line:#e2e8f0;--ink:#0f172a;--mut:#64748b}
*{box-sizing:border-box;margin:0;padding:0;-webkit-tap-highlight-color:transparent}
body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:var(--bg);min-height:100vh;color:var(--ink)}
.wrap{max-width:680px;margin:0 auto;padding-bottom:110px}
.center{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:14px;color:var(--mut);font-size:14px}
.spin{width:34px;height:34px;border:3px solid #e2e8f0;border-top-color:var(--brand);border-radius:50%;animation:sp .8s linear infinite}
@keyframes sp{to{transform:rotate(360deg)}}
.login{position:fixed;inset:0;background:linear-gradient(150deg,var(--deep),#1e3a8a 45%,var(--brand2));display:flex;align-items:center;justify-content:center;padding:18px;z-index:50}
.lcard{background:#fff;border-radius:22px;padding:30px 24px;width:min(94vw,400px);box-shadow:0 25px 60px rgba(15,23,42,.35)}
.logo{width:54px;height:54px;border-radius:16px;background:linear-gradient(135deg,var(--brand),var(--brand2));color:#fff;font-weight:800;font-size:22px;display:flex;align-items:center;justify-content:center;margin:0 auto 14px}
.lcard h1{text-align:center;font-size:18px;color:var(--deep)}
.lcard .sub{text-align:center;font-size:12.5px;color:var(--mut);margin:6px 0 20px;line-height:1.5}
.fld{margin-bottom:13px}.fld label{display:block;font-size:12px;font-weight:700;color:#475569;margin-bottom:5px}
.fld input,.fld select{width:100%;padding:13px 14px;font-size:16px;border:1.5px solid var(--line);border-radius:13px;outline:none;background:#f8fafc}
.fld input:focus,.fld select:focus{border-color:var(--brand);background:#fff}
.btn{width:100%;padding:14px;border:0;border-radius:13px;background:linear-gradient(135deg,var(--brand),var(--brand2));color:#fff;font-size:15px;font-weight:800;cursor:pointer}
.btn:disabled{opacity:.6}
.err{color:var(--red);font-size:12.5px;margin-top:12px;min-height:16px;text-align:center;font-weight:600}
header{background:linear-gradient(135deg,var(--deep),var(--brand) 55%,var(--brand2));color:#fff;padding:13px 14px 12px;position:sticky;top:0;z-index:10;box-shadow:0 4px 14px rgba(30,58,138,.25)}
.hrow{display:flex;align-items:center;justify-content:space-between;gap:8px}
.hrow h1{font-size:15.5px}.hrow .sub{font-size:10.5px;opacity:.85;margin-top:2px}
.who{font-size:10.5px;opacity:.85;margin-top:3px}
.hbtns{display:flex;gap:7px;align-items:center}
.hbtn{border:0;background:rgba(255,255,255,.16);color:#fff;font-size:11px;font-weight:700;border-radius:9px;padding:7px 10px;cursor:pointer}
.mode{font-size:10px;font-weight:800;letter-spacing:.5px;border-radius:20px;padding:4px 9px;background:rgba(255,255,255,.16)}
.mode.live{background:rgba(16,185,129,.28);color:#a7f3d0}
.counts{display:flex;gap:8px;margin-top:10px}
.counts div{flex:1;background:rgba(255,255,255,.12);border-radius:13px;padding:9px 6px;text-align:center}
.counts b{display:block;font-size:21px;font-variant-numeric:tabular-nums}
.counts span{font-size:9.5px;opacity:.85;text-transform:uppercase;letter-spacing:.4px}
.tabs{display:flex;gap:7px;margin-top:9px}
.tab{flex:1;border:0;border-radius:11px;padding:9px 4px;font-size:12.5px;font-weight:800;background:rgba(255,255,255,.14);color:#e0e7ff;cursor:pointer}
.tab.on{background:#fff;color:var(--deep)}
main{padding:12px 12px 20px}
.tools{display:flex;gap:8px;margin-bottom:6px}
#q{flex:1;padding:13px 15px;font-size:16px;border-radius:14px;border:1.5px solid var(--line);outline:none;background:#fff}
#q:focus{border-color:var(--brand)}
.chk{display:flex;align-items:center;gap:7px;font-size:11.5px;color:var(--mut);margin:6px 2px 10px}
.shown{font-size:11px;color:var(--mut);text-align:center;margin-bottom:10px}
.card{background:var(--card);border-radius:16px;padding:13px 15px;margin-bottom:10px;box-shadow:0 1px 4px rgba(15,23,42,.06);border-left:5px solid var(--line);transition:border-color .2s}
.card.present{border-left-color:var(--green);background:linear-gradient(0deg,var(--greenb),#fff 55%)}
.card h3{font-size:15.5px;line-height:1.3}
.nloc{font-size:12.5px;color:#475569;margin-top:2px}
.meta{font-size:12px;color:#475569;line-height:1.65;margin-top:5px}
`;

const B = `
.pill{display:inline-block;font-size:10px;font-weight:800;border-radius:7px;padding:2px 8px;margin:0 5px 5px 0;background:#eef2ff;color:var(--brand);border:1px solid #c7d2fe}
.pill.role{background:#fef3c7;color:#92400e;border-color:#fde68a}
.status{display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:800;color:var(--green);background:var(--greenb);border:1px solid var(--greenl);border-radius:8px;padding:3px 9px;margin-top:8px}
button.mark{margin-top:10px;width:100%;padding:12px;font-size:14.5px;font-weight:800;border:0;border-radius:12px;cursor:pointer;background:linear-gradient(135deg,var(--green),#047857);color:#fff}
button.mark:active{transform:scale(.99)}
button.undo{margin-top:9px;display:block;margin-left:auto;width:auto;padding:7px 16px;font-size:11.5px;font-weight:800;border-radius:9px;background:var(--redb);color:var(--red);border:1px solid var(--redl);cursor:pointer}
.empty{text-align:center;color:var(--mut);padding:30px 0;font-size:13.5px;line-height:1.6}
.panel{background:#fff;border-radius:16px;padding:16px;margin-bottom:12px;box-shadow:0 1px 4px rgba(15,23,42,.06)}
.panel h2{font-size:15px;color:var(--deep);margin-bottom:8px}
.panel p.note{font-size:12px;color:var(--mut);line-height:1.6;margin-bottom:10px}
.row{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
.row input,.row select{padding:10px;border:1.5px solid var(--line);border-radius:10px;font-size:13px;background:#fff;color:var(--ink);flex:1;min-width:100px}
.row button{padding:10px 16px;border:0;border-radius:10px;background:linear-gradient(135deg,var(--brand),var(--brand2));color:#fff;font-weight:800;font-size:13px;cursor:pointer}
.seg{display:flex;gap:8px;margin-bottom:10px}
.seg button{flex:1;padding:10px;border-radius:11px;border:1.5px solid var(--line);background:#f8fafc;color:#475569;font-weight:800;font-size:12.5px;cursor:pointer}
.seg button.on{border-color:var(--brand);background:#eef2ff;color:var(--deep)}
table{width:100%;border-collapse:collapse;font-size:11.5px}
th,td{text-align:left;padding:7px;border-bottom:1px solid #f1f5f9}
th{color:var(--mut);font-size:10px;text-transform:uppercase;letter-spacing:.4px}
.rolechip{font-size:10px;font-weight:800;border-radius:6px;padding:2px 7px;background:#eef2ff;color:var(--brand)}
.rolechip.admin{background:#fef3c7;color:#92400e}.rolechip.writer{background:#ecfdf5;color:var(--green)}
.inchip{font-size:10px;font-weight:700;border-radius:6px;padding:2px 7px;background:var(--greenb);color:var(--green)}
.inchip.out{background:#f1f5f9;color:var(--red)}
.toast{position:fixed;left:50%;transform:translateX(-50%);bottom:108px;background:#0f172a;color:#fff;padding:11px 18px;border-radius:22px;font-size:12.5px;opacity:0;transition:opacity .25s;pointer-events:none;z-index:60;max-width:88vw;text-align:center;font-weight:600}
.toast.show{opacity:1}
.hide{display:none!important}
.st{background:#f8fafc;border:1px solid var(--line);border-radius:12px;padding:10px;text-align:center}
.st b{display:block;font-size:18px}
.st span{font-size:9.5px;color:var(--mut);text-transform:uppercase;letter-spacing:.3px}
`;

export const CSS = A + B;
