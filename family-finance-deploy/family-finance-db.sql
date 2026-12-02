PRAGMA defer_foreign_keys=TRUE;
CREATE TABLE IF NOT EXISTS "d1_migrations"(
		id         INTEGER PRIMARY KEY AUTOINCREMENT,
		name       TEXT UNIQUE,
		applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
);
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(1,'0001_init.sql','2026-09-29 14:17:36');
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(2,'0002_large_expenses.sql','2026-09-30 04:14:25');
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(3,'0003_avatar.sql','2026-09-30 04:14:25');
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(4,'0004_asset_types_manage.sql','2026-09-30 04:14:25');
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(5,'0005_large_expense_freeform.sql','2026-09-30 08:08:59');
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(6,'0006_asset_item_negative.sql','2026-10-01 09:25:35');
CREATE TABLE users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT    NOT NULL UNIQUE,
  password_hash TEXT    NOT NULL,
  display_name  TEXT    NOT NULL,
  role          TEXT    NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  deleted_at    INTEGER DEFAULT NULL,
  created_at    INTEGER NOT NULL
, avatar TEXT DEFAULT '');
INSERT INTO "users" ("id","username","password_hash","display_name","role","deleted_at","created_at","avatar") VALUES(1,'admin','pbkdf2$100000$Y+wnLbU+6JaacZjOrm7oFA==$nni0hpwYuUxWI3QYVeJUazwPgBs+qVYT9/J75S2txRc=','管理员','admin',1790848902543,1790691812824,'🍀');
INSERT INTO "users" ("id","username","password_hash","display_name","role","deleted_at","created_at","avatar") VALUES(2,'liuheqing','pbkdf2$100000$rfbR3aR9pUhn4qCLiDHCxA==$zhxVsOVvsmJAotIT+29x8+3Lxia5NanUv4Q9muOgQ9s=','刘和青','admin',NULL,1790694263805,'👦');
INSERT INTO "users" ("id","username","password_hash","display_name","role","deleted_at","created_at","avatar") VALUES(3,'sunhuiyu','pbkdf2$100000$IJhlVCHofVyv0qPPY5HpUw==$B1ZwikWUjpAdQv0VCC7SY+8mRWgcgpRtLfrbGkQrw5U=','孙慧宇','admin',NULL,1790694493990,'👩');
CREATE TABLE asset_types (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT    NOT NULL UNIQUE,
  sort_order INTEGER NOT NULL DEFAULT 0
, deleted_at INTEGER DEFAULT NULL);
INSERT INTO "asset_types" ("id","name","sort_order","deleted_at") VALUES(1,'支付宝',1,NULL);
INSERT INTO "asset_types" ("id","name","sort_order","deleted_at") VALUES(2,'微信',3,NULL);
INSERT INTO "asset_types" ("id","name","sort_order","deleted_at") VALUES(3,'招商银行卡',6,NULL);
INSERT INTO "asset_types" ("id","name","sort_order","deleted_at") VALUES(4,'现金',9,NULL);
INSERT INTO "asset_types" ("id","name","sort_order","deleted_at") VALUES(5,'其他',10,NULL);
INSERT INTO "asset_types" ("id","name","sort_order","deleted_at") VALUES(6,'京东',4,NULL);
INSERT INTO "asset_types" ("id","name","sort_order","deleted_at") VALUES(7,'农业银行卡',7,NULL);
INSERT INTO "asset_types" ("id","name","sort_order","deleted_at") VALUES(8,'花呗',2,NULL);
INSERT INTO "asset_types" ("id","name","sort_order","deleted_at") VALUES(9,'京东白条',5,NULL);
INSERT INTO "asset_types" ("id","name","sort_order","deleted_at") VALUES(10,'股票账户',8,NULL);
CREATE TABLE monthly_reports (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL REFERENCES users(id),
  report_month TEXT    NOT NULL,
  income       INTEGER NOT NULL DEFAULT 0,
  total_assets INTEGER NOT NULL DEFAULT 0,
  remark       TEXT    DEFAULT '',
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL,
  UNIQUE (user_id, report_month)
);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(18,2,'2024-12',1308400,34820100,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(19,3,'2024-12',281200,8252800,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(20,2,'2025-01',1382900,32000100,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(21,3,'2025-01',740400,8866500,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(22,2,'2025-02',1346800,33145000,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(23,3,'2025-02',259200,9158500,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(24,2,'2025-03',1388500,34744700,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(25,3,'2025-03',299300,9405300,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(26,2,'2025-04',1386300,34171700,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(27,3,'2025-04',522700,9956600,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(28,2,'2025-05',4505100,37913200,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(29,3,'2025-05',742000,11165700,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(30,2,'2025-06',1352100,36794600,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(31,3,'2025-06',688000,13826900,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(32,2,'2025-07',1385300,36526000,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(33,3,'2025-07',387700,14184300,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(34,2,'2025-08',1385600,37503500,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(35,3,'2025-08',855600,15261250,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(36,2,'2025-09',1382500,38215400,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(37,3,'2025-09',841100,16053900,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(38,2,'2025-10',1335700,35820700,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(39,3,'2025-10',839400,19019600,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(40,2,'2025-11',1389800,36807500,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(41,3,'2025-11',718900,19669100,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(42,2,'2025-12',1366200,37421800,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(43,3,'2025-12',658500,20336200,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(44,2,'2026-01',1415800,36768000,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(45,3,'2026-01',808200,21273000,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(46,2,'2026-02',1296200,36263000,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(47,3,'2026-02',948600,15174900,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(48,2,'2026-03',1492100,8216500,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(49,3,'2026-03',275200,30229500,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(50,2,'2026-04',1404500,8216500,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(51,3,'2026-04',756661,30229500,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(52,2,'2026-05',4812400,8216500,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(53,3,'2026-05',456734,30229500,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(54,2,'2026-06',1496700,8216500,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(55,3,'2026-06',518422,30229500,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(56,2,'2026-07',1361000,8216500,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(57,3,'2026-07',486518,30229500,'',1790846769957,1790846769957);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(58,2,'2026-08',1355600,12201300,'',1790846769957,1790860855482);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(59,3,'2026-08',565880,1127300,'',1790846769957,1790858812978);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(60,2,'2026-09',1363800,12645400,'',1790846769957,1790861337082);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(61,3,'2026-09',600568,700600,'',1790846769957,1790859857378);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(62,2,'2026-10',1265700,9828100,'',1790860622367,1793751551832);
INSERT INTO "monthly_reports" ("id","user_id","report_month","income","total_assets","remark","created_at","updated_at") VALUES(63,3,'2026-10',686300,293900,'',1790861092343,1793371016479);
CREATE TABLE IF NOT EXISTS "large_expenses" (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  report_id   INTEGER NOT NULL REFERENCES monthly_reports(id) ON DELETE CASCADE,
  name        TEXT    NOT NULL DEFAULT '',
  amount      INTEGER NOT NULL CHECK (amount > 0),
  description TEXT    DEFAULT ''
);
INSERT INTO "large_expenses" ("id","report_id","name","amount","description") VALUES(10,61,'医疗',1000000,'SHY爸爸住院放疗');
INSERT INTO "large_expenses" ("id","report_id","name","amount","description") VALUES(14,60,'房租+物业费',771300,'');
INSERT INTO "large_expenses" ("id","report_id","name","amount","description") VALUES(24,62,'shy爸化疗',1000000,'');
INSERT INTO "large_expenses" ("id","report_id","name","amount","description") VALUES(25,62,'房租',771300,'');
INSERT INTO "large_expenses" ("id","report_id","name","amount","description") VALUES(26,62,'暖气',175800,'');
CREATE TABLE IF NOT EXISTS "asset_items" (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  report_id     INTEGER NOT NULL REFERENCES monthly_reports(id) ON DELETE CASCADE,
  asset_type_id INTEGER NOT NULL REFERENCES asset_types(id),
  amount        INTEGER NOT NULL CHECK (amount <> 0),
  remark        TEXT    DEFAULT ''
);
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(1,18,1,147500,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(2,18,8,-7100,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(3,18,2,12700,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(4,18,6,39200,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(5,18,10,33879200,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(6,18,3,648100,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(7,18,7,100500,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(8,19,3,8252800,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(9,20,1,1600,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(10,20,8,-389500,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(11,20,2,278600,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(12,20,6,39200,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(13,20,9,-48600,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(14,20,10,31879200,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(15,20,3,239600,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(16,21,3,8866500,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(17,22,1,44500,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(18,22,8,-133700,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(19,22,2,9700,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(20,22,6,39300,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(21,22,9,-48600,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(22,22,10,31879200,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(23,22,3,1354600,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(24,23,2,62300,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(25,23,3,9096200,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(26,24,1,420500,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(27,24,8,-164900,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(28,24,2,71400,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(29,24,6,82300,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(30,24,9,-8300,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(31,24,10,31879200,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(32,24,3,2044500,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(33,24,7,420000,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(34,25,2,6600,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(35,25,3,9398700,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(36,26,1,5900,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(37,26,8,-181200,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(38,26,2,109200,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(39,26,6,82400,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(40,26,9,-114900,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(41,26,10,33879200,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(42,26,3,391100,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(43,27,2,40000,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(44,27,3,9916600,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(45,28,1,5900,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(46,28,8,-251500,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(47,28,2,273200,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(48,28,6,78000,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(49,28,10,33879200,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(50,28,3,3928400,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(51,29,8,-14500,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(52,29,2,11200,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(53,29,3,11169000,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(54,30,1,206400,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(55,30,8,-171100,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(56,30,2,132200,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(57,30,6,278200,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(58,30,9,-112800,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(59,30,10,33879200,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(60,30,3,2582500,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(61,31,8,-8000,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(62,31,3,13834900,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(63,32,1,141500,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(64,32,2,19700,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(65,32,6,165500,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(66,32,10,33879200,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(67,32,3,2320100,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(68,33,8,-14300,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(69,33,3,14198600,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(70,34,1,990000,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(71,34,2,62400,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(72,34,6,165600,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(73,34,10,33879200,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(74,34,3,2406300,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(75,35,1,50000,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(76,35,8,-3150,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(77,35,2,150000,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(78,35,3,15064400,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(79,36,1,698100,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(80,36,2,135600,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(81,36,6,131100,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(82,36,10,33879200,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(83,36,3,3371400,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(84,37,1,42900,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(85,37,8,-45600,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(86,37,2,132200,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(87,37,3,15924400,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(88,38,1,352800,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(89,38,2,200600,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(90,38,6,131300,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(91,38,9,-151500,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(92,38,10,33879200,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(93,38,3,1408300,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(94,39,1,257400,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(95,39,8,-30300,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(96,39,2,18300,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(97,39,3,18774200,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(98,40,1,207600,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(99,40,2,89300,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(100,40,6,180000,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(101,40,10,33879200,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(102,40,3,2451400,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(103,41,1,224800,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(104,41,8,-2400,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(105,41,3,19446700,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(106,42,1,47800,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(107,42,2,3400,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(108,42,6,100900,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(109,42,9,-79200,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(110,42,10,33879200,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(111,42,3,3469700,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(112,43,1,219800,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(113,43,2,8000,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(114,43,3,20108400,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(115,44,1,11800,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(116,44,2,433200,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(117,44,6,521800,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(118,44,9,-365800,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(119,44,10,33879200,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(120,44,3,2287800,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(121,45,1,320000,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(122,45,8,-7900,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(123,45,2,15400,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(124,45,3,20945500,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(125,46,1,76600,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(126,46,2,68300,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(127,46,6,321400,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(128,46,9,-168700,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(129,46,10,33879200,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(130,46,3,2086200,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(131,47,1,321400,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(132,47,2,81900,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(133,47,3,14771600,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(134,48,1,99000,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(135,48,2,267500,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(136,48,6,41300,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(137,48,9,-330700,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(138,48,10,7200000,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(139,48,3,939400,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(140,49,1,121500,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(141,49,2,28000,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(142,49,3,30080000,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(143,50,1,99000,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(144,50,2,267500,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(145,50,6,41300,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(146,50,9,-330700,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(147,50,10,7200000,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(148,50,3,939400,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(149,51,1,121500,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(150,51,2,28000,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(151,51,3,30080000,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(152,52,1,99000,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(153,52,2,267500,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(154,52,6,41300,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(155,52,9,-330700,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(156,52,10,7200000,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(157,52,3,939400,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(158,53,1,121500,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(159,53,2,28000,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(160,53,3,30080000,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(161,54,1,99000,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(162,54,2,267500,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(163,54,6,41300,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(164,54,9,-330700,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(165,54,10,7200000,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(166,54,3,939400,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(167,55,1,121500,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(168,55,2,28000,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(169,55,3,30080000,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(170,56,1,99000,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(171,56,2,267500,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(172,56,6,41300,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(173,56,9,-330700,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(174,56,10,7200000,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(175,56,3,939400,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(176,57,1,121500,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(177,57,2,28000,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(178,57,3,30080000,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(196,59,2,98900,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(197,59,3,1028400,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(209,61,2,74500,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(210,61,3,626100,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(256,58,1,198400,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(257,58,2,69500,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(258,58,6,76600,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(259,58,3,4256800,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(260,58,10,7600000,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(269,60,1,111000,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(270,60,2,320500,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(271,60,6,76600,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(272,60,9,-14000,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(273,60,3,4551300,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(274,60,10,7600000,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(290,63,2,20000,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(291,63,3,273900,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(292,62,1,157200,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(293,62,2,107400,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(294,62,6,22600,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(295,62,3,3842200,'');
INSERT INTO "asset_items" ("id","report_id","asset_type_id","amount","remark") VALUES(296,62,10,5698700,'');
DELETE FROM sqlite_sequence;
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('asset_types',10);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('d1_migrations',6);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('users',3);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('monthly_reports',63);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('large_expenses',26);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('asset_items',296);
CREATE INDEX idx_reports_user_month ON monthly_reports (user_id, report_month);
CREATE INDEX idx_reports_month      ON monthly_reports (report_month);
CREATE INDEX idx_reports_month_user ON monthly_reports (report_month, user_id);
CREATE INDEX idx_large_expenses_report ON large_expenses (report_id);
