/**
 * =====================================================
 * api.js
 * -----------------------------------------------------
 * ฟังก์ชัน CRUD ทั้งหมดของระบบ
 * แทนที่ google.script.run เดิมทั้งหมด
 * =====================================================
 */

import { supabase, uploadImage, base64ToFile } from "./supabase-client.js";
import { TABLES } from "./config.js";
import { generateId, getTodayISO } from "./utils.js";

/**
 * บันทึก Log การใช้งาน
 * @param {string} userName 
 * @param {string} userPhone 
 * @param {string} menu 
 * @param {string} action 
 * @param {string} detail 
 */
export async function logAction(userName, userPhone, menu, action, detail) {
  try {
    await supabase.from(TABLES.LOGS).insert({
      "วันเวลา": new Date().toISOString(),
      "ผู้ใช้งาน": userName || "-",
      "เบอร์โทร": userPhone || "-",
      "เมนู": menu,
      "การกระทำ": action,
      "รายละเอียด": detail
    });
  } catch (e) {
    console.warn("Log error:", e);
  }
}

/**
 * โหลดข้อมูลทั้งหมดของแอปในครั้งเดียว
 * @returns {Promise<object>}
 */
export async function getAllAppData() {
  const [missions, board, cooking, finance, summary, directory] = await Promise.all([
    fetchTable(TABLES.MISSIONS),
    fetchTable(TABLES.BOARD),
    fetchTable(TABLES.COOKING),
    fetchTable(TABLES.FINANCE),
    fetchTable(TABLES.SUMMARY),
    fetchTable(TABLES.DIRECTORY)
  ]);

  return {
    missions: missions,
    board: board,
    cooking: cooking,
    finance: finance,
    summary: summary,
    directory: directory
  };
}

/**
 * ดึงข้อมูลทั้งตาราง
 * @param {string} tableName 
 * @returns {Promise<array>}
 */
async function fetchTable(tableName) {
  const { data, error } = await supabase
    .from(tableName)
    .select("*")
    .order("created_at", { ascending: false });

  if (error) throw new Error(`${tableName}: ${error.message}`);
  return data || [];
}

// =====================================================
// 1. กระดานภารกิจทั่วไป
// =====================================================

/**
 * บันทึก / แก้ไขงานในกระดานภารกิจ
 */
export async function saveBoardTask(data, user) {
  if (data.id) {
    // Update
    const { error } = await supabase
      .from(TABLES.BOARD)
      .update({
        "วันที่": data.date,
        "เวลา": data.time,
        "หัวข้อภารกิจ": data.title,
        "สถานที่": data.location,
        "ผู้รับผิดชอบ": data.assignee,
        "สถานะ": data.status,
        "หมายเหตุ": data.note,
        "ผู้บันทึก": user.name
      })
      .eq("รหัสงาน", data.id);

    if (error) throw error;
    await logAction(user.name, user.phone, "กระดานภารกิจ", "แก้ไขงานทั่วไป", data.title);
  } else {
    // Insert
    const id = generateId("TSK");
    const { error } = await supabase.from(TABLES.BOARD).insert({
      "รหัสงาน": id,
      "วันที่": data.date,
      "เวลา": data.time,
      "หัวข้อภารกิจ": data.title,
      "สถานที่": data.location,
      "ผู้รับผิดชอบ": data.assignee,
      "สถานะ": data.status || "รอดำเนินการ",
      "หมายเหตุ": data.note || "",
      "ผู้บันทึก": user.name
    });
    if (error) throw error;
    await logAction(user.name, user.phone, "กระดานภารกิจ", "เพิ่มงานทั่วไป", data.title);
  }
  return { success: true };
}

// =====================================================
// 2. แจ้งภารกิจ
// =====================================================

/**
 * บันทึก / แก้ไขภารกิจกู้ภัย
 */
export async function saveMission(data, user) {
  const now = new Date().toISOString();

  if (data.id) {
    const { error } = await supabase
      .from(TABLES.MISSIONS)
      .update({
        "ระดับวง": data.flag,
        "พื้นที่/หมู่บ้าน": data.village,
        "พิกัดMaps": data.maps || "",
        "จำนวนคน/ครัวเรือน": data.affected || "",
        "กลุ่มเปราะบาง": data.vulnerable || "",
        "ผู้ติดต่อ/เบอร์โทร": data.contact || "",
        "รายละเอียด": data.details || "",
        "เวลาอัปเดต": now
      })
      .eq("รหัสภารกิจ", data.id);

    if (error) throw error;
    await logAction(user.name, user.phone, "แจ้งภารกิจ", "แก้ไขข้อมูลเคส", `${data.id} (${data.village})`);
  } else {
    const id = generateId("MSN");
    const { error } = await supabase.from(TABLES.MISSIONS).insert({
      "รหัสภารกิจ": id,
      "ระดับวง": data.flag,
      "พื้นที่/หมู่บ้าน": data.village,
      "พิกัดMaps": data.maps || "",
      "จำนวนคน/ครัวเรือน": data.affected || "",
      "กลุ่มเปราะบาง": data.vulnerable || "",
      "ผู้ติดต่อ/เบอร์โทร": data.contact || "",
      "รายละเอียด": data.details || "",
      "สถานะ": "รอรับภารกิจ",
      "ผู้บันทึก": user.name,
      "เวลาอัปเดต": now
    });
    if (error) throw error;
    await logAction(user.name, user.phone, "แจ้งภารกิจ", "แจ้งเคสใหม่", `${id} - ${data.village}`);
  }
  return { success: true };
}

/**
 * รับภารกิจ (เปลี่ยนสถานะเป็นกำลังดำเนินการ)
 */
export async function acceptMission(data, user) {
  const now = new Date().toISOString();
  const { error } = await supabase
    .from(TABLES.MISSIONS)
    .update({
      "สถานะ": "กำลังดำเนินการ",
      "หัวหน้าชุดรับงาน": data.leader,
      "จำนวนกำลังพล": data.teamCount,
      "วันที่ลงพื้นที่": data.deployDate,
      "เวลาลงพื้นที่": data.deployTime,
      "หมายเหตุทีม": data.teamNote || "",
      "เวลาอัปเดต": now
    })
    .eq("รหัสภารกิจ", data.id);

  if (error) throw error;
  await logAction(user.name, user.phone, "รับภารกิจ", "กดรับภารกิจ", `${data.id} โดย ${data.leader}`);
  return { success: true };
}

/**
 * ปิดภารกิจ (พร้อมแนบรูป)
 */
export async function completeMission(data, user) {
  const now = new Date().toISOString();
  let photoUrl = "";

  if (data.photoFile) {
    photoUrl = await uploadImage(data.photoFile, "MISSION");
  }

  // ดึงหมายเหตุเดิมมาก่อน
  const { data: rows } = await supabase
    .from(TABLES.MISSIONS)
    .select("หมายเหตุทีม")
    .eq("รหัสภารกิจ", data.id)
    .limit(1);

  let newNote = rows?.[0]?.["หมายเหตุทีม"] || "";
  if (data.closeNote) {
    newNote = (newNote ? newNote + " | " : "") + "ปิดงาน: " + data.closeNote;
  }

  const updateData = {
    "สถานะ": "เสร็จสิ้น",
    "หมายเหตุทีม": newNote,
    "เวลาอัปเดต": now
  };
  if (photoUrl) updateData["รูปภาพปิดงาน"] = photoUrl;

  const { error } = await supabase
    .from(TABLES.MISSIONS)
    .update(updateData)
    .eq("รหัสภารกิจ", data.id);

  if (error) throw error;
  await logAction(user.name, user.phone, "รับภารกิจ", "ปิดภารกิจพร้อมรูปภาพ", data.id);
  return { success: true };
}

// =====================================================
// 3. คิวทำกับข้าว
// =====================================================

export async function saveCookingQueue(data, user) {
  let photoUrl = data.existingPhoto || "";

  if (data.photoFile) {
    photoUrl = await uploadImage(data.photoFile, "COOKING");
  }

  if (data.id) {
    const { error } = await supabase
      .from(TABLES.COOKING)
      .update({
        "หมู่บ้าน/ครัวเรือน": data.kitchenVillage,
        "วันที่ส่ง": data.date,
        "มื้ออาหาร": data.meal,
        "จำนวนกล่อง": data.boxes,
        "พื้นที่เป้าหมาย": data.targetVillage,
        "ผู้ประสานงาน": data.coordinator,
        "สถานะ": data.status,
        "รูปภาพส่งมอบ": photoUrl,
        "ผู้บันทึก": user.name
      })
      .eq("รหัสคิว", data.id);

    if (error) throw error;
    await logAction(user.name, user.phone, "คิวทำกับข้าว", "อัปเดตคิวครัว", data.kitchenVillage);
  } else {
    const id = generateId("CKG");
    const { error } = await supabase.from(TABLES.COOKING).insert({
      "รหัสคิว": id,
      "หมู่บ้าน/ครัวเรือน": data.kitchenVillage,
      "วันที่ส่ง": data.date,
      "มื้ออาหาร": data.meal,
      "จำนวนกล่อง": data.boxes,
      "พื้นที่เป้าหมาย": data.targetVillage,
      "ผู้ประสานงาน": data.coordinator || "",
      "สถานะ": data.status || "กำลังทำ",
      "รูปภาพส่งมอบ": photoUrl,
      "ผู้บันทึก": user.name
    });
    if (error) throw error;
    await logAction(user.name, user.phone, "คิวทำกับข้าว", "เพิ่มคิวครัว", `${data.kitchenVillage} (${data.boxes} กล่อง)`);
  }
  return { success: true };
}

// =====================================================
// 4. บัญชีรายรับ-รายจ่าย
// =====================================================

export async function saveFinanceRecord(data, user) {
  let slipUrl = data.existingSlip || "";

  if (data.photoFile) {
    slipUrl = await uploadImage(data.photoFile, "SLIP");
  }

  const nowTime = new Date().toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" });

  if (data.id) {
    const { error } = await supabase
      .from(TABLES.FINANCE)
      .update({
        "วันที่": data.date,
        "เวลา": data.time || nowTime,
        "ประเภท": data.type,
        "หมวดหมู่": data.category,
        "รายการ": data.title,
        "จำนวนเงิน": Number(data.amount),
        "รูปสลิป": slipUrl,
        "ผู้บันทึก": user.name
      })
      .eq("รหัสรายการ", data.id);

    if (error) throw error;
    await logAction(user.name, user.phone, "บัญชี", "แก้ไขรายการบัญชี", data.title);
  } else {
    const id = generateId("FIN");
    const { error } = await supabase.from(TABLES.FINANCE).insert({
      "รหัสรายการ": id,
      "วันที่": data.date,
      "เวลา": data.time || nowTime,
      "ประเภท": data.type,
      "หมวดหมู่": data.category,
      "รายการ": data.title,
      "จำนวนเงิน": Number(data.amount),
      "รูปสลิป": slipUrl,
      "ผู้บันทึก": user.name
    });
    if (error) throw error;
    await logAction(user.name, user.phone, "บัญชี", `บันทึก${data.type}`, `${data.title} ${data.amount} บาท`);
  }
  return { success: true };
}

// =====================================================
// 5. สรุปผลการดำเนินงาน
// =====================================================

export async function saveOperationSummary(data, user) {
  const id = generateId("SUM");
  const nowTime = new Date().toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" });

  const { error } = await supabase.from(TABLES.SUMMARY).insert({
    "รหัสสรุป": id,
    "วันที่สรุป": data.date || getTodayISO(),
    "เวลา": nowTime,
    "เคสทั้งหมด": Number(data.totalCases || 0),
    "เคสเสร็จสิ้น": Number(data.doneCases || 0),
    "กำลังดำเนินการ": Number(data.activeCases || 0),
    "ข้าวกล่องส่งมอบ(กล่อง)": Number(data.deliveredBoxes || 0),
    "ยอดบริจาคสะสม(บาท)": Number(data.totalDonate || 0),
    "รายจ่ายสะสม(บาท)": Number(data.totalExpense || 0),
    "คงเหลือสุทธิ(บาท)": Number(data.netBalance || 0),
    "หมายเหตุ/ไฮไลต์ภารกิจ": data.highlight || "",
    "ผู้บันทึก": user.name
  });

  if (error) throw error;
  await logAction(user.name, user.phone, "สรุปผลการดำเนินงาน", "บันทึกสรุปผล", data.date || getTodayISO());
  return { success: true };
}

// =====================================================
// 6. รายชื่อเครือข่าย
// =====================================================

export async function saveDirectoryItem(data, user) {
  if (data.id) {
    const { error } = await supabase
      .from(TABLES.DIRECTORY)
      .update({
        "หมวดหมู่": data.category,
        "ชื่อ-สกุล/ชื่อหมู่บ้าน": data.name,
        "เบอร์โทร": data.phone || "",
        "พื้นที่/ตำบล": data.area || "",
        "ศักยภาพ/หมายเหตุ": data.note || "",
        "ผู้บันทึก": user.name
      })
      .eq("รหัสรายชื่อ", data.id);

    if (error) throw error;
    await logAction(user.name, user.phone, "รายชื่อ", "แก้ไขรายชื่อ", data.name);
  } else {
    const id = generateId("DIR");
    const { error } = await supabase.from(TABLES.DIRECTORY).insert({
      "รหัสรายชื่อ": id,
      "หมวดหมู่": data.category,
      "ชื่อ-สกุล/ชื่อหมู่บ้าน": data.name,
      "เบอร์โทร": data.phone || "",
      "พื้นที่/ตำบล": data.area || "",
      "ศักยภาพ/หมายเหตุ": data.note || "",
      "ผู้บันทึก": user.name
    });
    if (error) throw error;
    await logAction(user.name, user.phone, "รายชื่อ", "เพิ่มรายชื่อ", `${data.category}: ${data.name}`);
  }
  return { success: true };
}


// =====================================================
// 7. ลบรายการทั่วไป
// =====================================================

export async function deleteRecord(tableKey, id, user, menuName) {
  const tableMap = {
    BOARD: TABLES.BOARD,
    MISSIONS: TABLES.MISSIONS,
    COOKING: TABLES.COOKING,
    FINANCE: TABLES.FINANCE,
    SUMMARY: TABLES.SUMMARY,
    DIRECTORY: TABLES.DIRECTORY
  };

  const idColumnMap = {
    BOARD: "รหัสงาน",
    MISSIONS: "รหัสภารกิจ",
    COOKING: "รหัสคิว",
    FINANCE: "รหัสรายการ",
    SUMMARY: "รหัสสรุป",
    DIRECTORY: "รหัสรายชื่อ"
  };

  const tableName = tableMap[tableKey];
  const idCol = idColumnMap[tableKey];

  if (!tableName || !idCol) {
    throw new Error("ไม่พบตารางหรือรหัสรายการที่ต้องการลบ");
  }

  if (!id) {
    throw new Error("ไม่พบรหัสรายการที่ต้องการลบ");
  }

  // สั่งลบและตรวจสอบผลลัพธ์จาก Supabase
  const { data, error } = await supabase
    .from(tableName)
    .delete()
    .eq(idCol, id)
    .select(idCol);

  if (error) {
    console.error("Delete error:", error);
    throw new Error(
      `ไม่สามารถลบข้อมูลในเมนู ${menuName}: ${error.message}`
    );
  }

  if (!data || data.length === 0) {
    throw new Error(
      "ไม่พบข้อมูลที่ถูกลบ กรุณาตรวจสอบสิทธิ์การลบใน Supabase"
    );
  }

  // บันทึกประวัติการลบ
  await logAction(
    user?.name,
    user?.phone,
    menuName,
    "ลบรายการ",
    id
  );

  return { success: true };
}
