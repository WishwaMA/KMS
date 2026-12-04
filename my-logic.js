import { initializeApp } from "https://www.gstatic.com/firebasejs/12.11.0/firebase-app.js";
import { getDatabase, ref, onValue, update, push, remove } from "https://www.gstatic.com/firebasejs/12.11.0/firebase-database.js";

// Firebase Configuration
const firebaseConfig = {
    apiKey: "AIzaSyBkC75ZGm1iXXYdKR8lDNIP_l27RR5b8fM",
    authDomain: "mathswithmalindasirweb.firebaseapp.com",
    projectId: "mathswithmalindasirweb",
    databaseURL: "https://mathswithmalindasirweb-default-rtdb.asia-southeast1.firebasedatabase.app",
    storageBucket: "mathswithmalindasirweb.firebasestorage.app",
    messagingSenderId: "806771086827",
    appId: "1:806771086827:web:55978c72cac010a3d935ae"
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

let editModal;
let allUsersMap = {};
let gradeRecordingsCache = {};
let unsubscribeGradeLinks = null;
let unsubscribeOldRecordings = null;
let unsubscribeStudentRecs = null;

function formatGradeDisplay(rawGrade) {
    const num = parseInt(String(rawGrade || "").replace(/\D+/g, ""), 10);
    if (Number.isNaN(num)) return "-";
    if (num >= 6 && num <= 11) return `Grade ${String(num).padStart(2, "0")}`;
    return `Grade ${num}`;
}

function resolveWatchHref(rawUrl) {
    const trimmed = String(rawUrl || "").trim();
    if (!trimmed) return "#";
    if (trimmed.includes("zoom.us")) return trimmed;

    const regExp = /(?:youtube\.com\/(?:[^\/]+\/.+\/||(?:v|e(?:mbed)?|live)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/;
    const match = trimmed.match(regExp);
    if (match && match[1]) {
        return `watch.html?v=${match[1]}`;
    }
    return trimmed;
}

document.addEventListener("DOMContentLoaded", () => {
    editModal = new bootstrap.Modal(document.getElementById('editModal'));

    // Tab 1 events
    document.getElementById("addNewBtn").addEventListener("click", openAddModal);
    document.getElementById("saveBtn").addEventListener("click", saveData);
    document.getElementById("gradeSelect").addEventListener("change", (e) => loadData(e.target.value));

    // Tab 2 events
    document.getElementById("studentFilterInput").addEventListener("input", populateStudentDropdown);
    document.getElementById("studentSelect").addEventListener("change", handleStudentChange);
    document.getElementById("sourceGradeSelect").addEventListener("change", (e) => loadOldRecordingsForSelect(e.target.value));
    document.getElementById("oldRecordingSelect").addEventListener("change", handleOldRecordingPick);
    document.getElementById("stuRecDurationType").addEventListener("change", toggleDurationInputs);
    document.getElementById("assignStudentRecBtn").addEventListener("click", assignRecordingToStudent);

    // Initial Loads
    loadData("grade11");
    loadStudentsList();
    loadOldRecordingsForSelect("grade11");
});

// ================= TAB 1: CLASS LINKS =================
function loadData(grade) {
    const container = document.getElementById("adminLinksContainer");

    if (typeof unsubscribeGradeLinks === "function") {
        unsubscribeGradeLinks();
        unsubscribeGradeLinks = null;
    }

    unsubscribeGradeLinks = onValue(ref(db, `grades/${grade}`), (snapshot) => {
        const data = snapshot.val();
        container.innerHTML = "";

        if (!data) {
            container.innerHTML = `
                <div class='text-center p-5 text-muted'>
                    <h5>දැනට මෙම ශ්‍රේණිය සඳහා දත්ත නොමැත.</h5>
                    <p class='small'>අලුත් ලින්ක් එකක් එකතු කිරීමට '+ Add New Class' කියන එක Click කරන්න.</p>
                </div>`;
            return;
        }

        Object.keys(data).forEach(key => {
            const item = data[key];
            if (!item) return;

            const col = document.createElement("div");
            col.className = "col-md-6 mb-3";

            const cat = String(item.category || 'both').toLowerCase();
            let badgeColor = 'bg-success';
            if (cat === 'theory') badgeColor = 'bg-primary';
            if (cat === 'paper') badgeColor = 'bg-warning text-dark';

            col.innerHTML = `
                <div class="card p-4 h-100 border-0 shadow-sm rounded-4">
                    <div class="d-flex justify-content-between align-items-center mb-2">
                        <h5 class="fw-bold mb-0">${item.title || ''}</h5>
                        <span class="badge ${badgeColor} rounded-pill">${cat.toUpperCase()}</span>
                    </div>
                    <p class="text-muted small text-truncate mb-2">${item.url || ''}</p>
                    <div class="d-flex gap-2 mb-3">
                        <span class="badge ${item.active ? 'bg-success' : 'bg-danger'} rounded-pill">
                            ${item.active ? 'Active' : 'Inactive'}
                        </span>
                        ${item.isLive ? '<span class="badge bg-danger rounded-pill">🔴 LIVE</span>' : ''}
                    </div>
                    <div class="d-flex gap-2">
                        <button type="button" class="btn btn-primary btn-sm rounded-pill flex-grow-1 edit-btn"
                            data-grade="${grade}"
                            data-key="${key}"
                            data-title="${encodeURIComponent(item.title || '')}"
                            data-url="${encodeURIComponent(item.url || '')}"
                            data-active="${Boolean(item.active)}"
                            data-category="${cat}"
                            data-islive="${Boolean(item.isLive)}">
                            <i class="bi bi-pencil-square"></i> Edit
                        </button>
                        <button type="button" class="btn btn-outline-danger btn-sm rounded-pill px-3 delete-btn" data-grade="${grade}" data-key="${key}">
                            <i class="bi bi-trash"></i>
                        </button>
                    </div>
                </div>`;
            container.appendChild(col);
        });

        document.querySelectorAll('.edit-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const target = e.currentTarget;
                openEdit(
                    target.dataset.grade,
                    target.dataset.key,
                    decodeURIComponent(target.dataset.title),
                    decodeURIComponent(target.dataset.url),
                    target.dataset.active === 'true',
                    target.dataset.category,
                    target.dataset.islive === 'true'
                );
            });
        });

        document.querySelectorAll('.delete-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const target = e.currentTarget;
                deleteLink(target.dataset.grade, target.dataset.key);
            });
        });
    }, (error) => {
        console.error("Firebase Read Error:", error);
        container.innerHTML = `<div class='text-center p-5 text-danger'>දත්ත ලෝඩ් කිරීමේදී දෝෂයක් සිදු විය: ${error.message}</div>`;
    });
}

function openAddModal() {
    document.getElementById("editKey").value = "NEW";
    document.getElementById("editTitle").value = "";
    document.getElementById("editUrl").value = "";
    document.getElementById("editCategory").value = "both";
    document.getElementById("editActive").checked = true;
    document.getElementById("editIsLive").checked = false;
    document.querySelector(".modal-title").innerText = "Add New Class Link";
    editModal.show();
}

function openEdit(grade, key, title, url, active, category = 'both', isLive = false) {
    document.getElementById("editKey").value = `${grade}/${key}`;
    document.getElementById("editTitle").value = title;
    document.getElementById("editUrl").value = url;
    document.getElementById("editCategory").value = category;
    document.getElementById("editActive").checked = active;
    document.getElementById("editIsLive").checked = isLive;
    document.querySelector(".modal-title").innerText = "Update Class Details";
    editModal.show();
}

async function deleteLink(grade, key) {
    if (confirm("මෙම ලින්ක් එක සම්පූර්ණයෙන්ම මකා දැමීමට ඔබට අවශ්‍යද?")) {
        try {
            await remove(ref(db, `grades/${grade}/${key}`));
            alert("සාර්ථකව මකා දැමුවා!");
        } catch (e) {
            alert("Error: " + e.message);
        }
    }
}

async function saveData() {
    const mode = document.getElementById("editKey").value;
    const currentGrade = document.getElementById("gradeSelect").value;
    const titleVal = document.getElementById("editTitle").value.trim();
    const urlVal = document.getElementById("editUrl").value.trim();

    if (!titleVal || !urlVal) {
        alert("කරුණාකර සියලු විස්තර ඇතුළත් කරන්න!");
        return;
    }

    const data = {
        title: titleVal,
        url: urlVal,
        category: document.getElementById("editCategory").value,
        active: document.getElementById("editActive").checked,
        isLive: document.getElementById("editIsLive").checked,
        teacher: "Malinda Sir"
    };

    try {
        if (mode === "NEW") {
            await push(ref(db, `grades/${currentGrade}`), data);
            alert("අලුත් පන්තිය සාර්ථකව ඇතුළත් කළා!");
        } else {
            await update(ref(db, `grades/${mode}`), data);
            alert("සාර්ථකව වෙනස් කළා!");
        }
        editModal.hide();
    } catch (e) {
        alert("Error: " + e.message);
    }
}

// ================= TAB 2: STUDENT RECORDING ACCESS =================
function loadStudentsList() {
    onValue(ref(db, "users"), (snapshot) => {
        allUsersMap = snapshot.val() || {};
        populateStudentDropdown();
    });
}

function populateStudentDropdown() {
    const select = document.getElementById("studentSelect");
    const filter = (document.getElementById("studentFilterInput").value || "").trim().toLowerCase();
    const previousValue = select.value;

    const keys = Object.keys(allUsersMap).filter(id => {
        const u = allUsersMap[id] || {};
        const stId = String(u.classId || id).toLowerCase();
        const name = (u.name || "").toLowerCase();
        const gradeNum = parseInt(String(u.grade || "").replace(/\D+/g, ""), 10);
        const paddedGrade = !Number.isNaN(gradeNum) ? `g${String(gradeNum).padStart(2, "0")}` : "";
        const gradeStr = u.grade ? `grade ${u.grade} g${u.grade} ${paddedGrade}` : "";
        return !filter || stId.includes(filter) || name.includes(filter) || gradeStr.includes(filter);
    });

    if (!keys.length) {
        select.innerHTML = `<option value="">-- ශිෂ්‍යයෙකු හමු නොවීය --</option>`;
        updateSelectedStudentMeta("");
        listenStudentRecordings("");
        return;
    }

    select.innerHTML = keys.map(id => {
        const u = allUsersMap[id] || {};
        const stId = u.classId || id;
        const gLabel = u.grade ? ` (${formatGradeDisplay(u.grade)})` : "";
        return `<option value="${stId}">${stId} - ${u.name || "Unnamed"}${gLabel}</option>`;
    }).join("");

    if (previousValue && keys.some(k => (allUsersMap[k]?.classId || k) === previousValue)) {
        select.value = previousValue;
    }

    handleStudentChange();
}

function handleStudentChange() {
    const studentId = document.getElementById("studentSelect").value;
    updateSelectedStudentMeta(studentId);
    listenStudentRecordings(studentId);
}

function updateSelectedStudentMeta(studentId) {
    const metaEl = document.getElementById("selectedStudentMeta");
    const headingEl = document.getElementById("activeStudentHeading");

    if (!studentId || !allUsersMap[studentId]) {
        metaEl.textContent = "";
        headingEl.textContent = "-";
        return;
    }

    const u = allUsersMap[studentId];
    const subText = `Theory: ${u.subCourses?.theory ? "Yes" : "No"}, Paper: ${u.subCourses?.paper ? "Yes" : "No"}`;
    headingEl.textContent = `${studentId} (${u.name || ""})`;
    metaEl.innerHTML = `Grade: <strong>${formatGradeDisplay(u.grade)}</strong> • Institute: <strong>${u.institute || "-"}</strong> • Status: <strong>${u.status || "active"}</strong> • <span>${subText}</span>`;
}

function loadOldRecordingsForSelect(grade) {
    const select = document.getElementById("oldRecordingSelect");
    select.innerHTML = `<option value="">-- Custom / Manual Link ඇතුළත් කරන්න --</option>`;

    if (typeof unsubscribeOldRecordings === "function") {
        unsubscribeOldRecordings();
        unsubscribeOldRecordings = null;
    }

    unsubscribeOldRecordings = onValue(ref(db, `grades/${grade}`), (snapshot) => {
        const data = snapshot.val() || {};
        gradeRecordingsCache[grade] = data;

        const currentGradeVal = document.getElementById("sourceGradeSelect").value;
        if (currentGradeVal !== grade) return;

        const prevRecKey = select.value;
        select.innerHTML = `<option value="">-- Custom / Manual Link ඇතුළත් කරන්න --</option>` +
            Object.keys(data).map(key => {
                const item = data[key] || {};
                const tag = item.active === false ? "[Inactive/Old]" : "[Class]";
                return `<option value="${key}">${tag} ${item.title || key}</option>`;
            }).join("");

        if (prevRecKey && data[prevRecKey]) {
            select.value = prevRecKey;
        }
    });
}

function handleOldRecordingPick() {
    const grade = document.getElementById("sourceGradeSelect").value;
    const key = document.getElementById("oldRecordingSelect").value;
    if (!key || !gradeRecordingsCache[grade] || !gradeRecordingsCache[grade][key]) return;

    const picked = gradeRecordingsCache[grade][key];
    document.getElementById("stuRecTitle").value = picked.title || "";
    document.getElementById("stuRecUrl").value = picked.url || "";
}

function toggleDurationInputs() {
    const mode = document.getElementById("stuRecDurationType").value;
    document.getElementById("durationDaysBox").style.display = mode === "days" ? "block" : "none";
    document.getElementById("durationUntilBox").style.display = mode === "until" ? "block" : "none";
}

function computeExpiryTimestamp() {
    const mode = document.getElementById("stuRecDurationType").value;
    if (mode === "lifetime") {
        return { isLifetime: true, expiresAt: null, durationLabel: "Lifetime" };
    }
    if (mode === "days") {
        const days = parseInt(document.getElementById("stuRecDays").value, 10) || 1;
        const exp = Date.now() + days * 24 * 60 * 60 * 1000;
        return { isLifetime: false, expiresAt: exp, durationLabel: `${days} Day(s)` };
    }
    const dtVal = document.getElementById("stuRecUntil").value;
    if (!dtVal) return null;
    const exp = new Date(dtVal).getTime();
    if (Number.isNaN(exp)) return null;
    return { isLifetime: false, expiresAt: exp, durationLabel: `Until ${new Date(exp).toLocaleString()}` };
}

function isExpired(rec) {
    if (!rec || rec.isLifetime) return false;
    if (!rec.expiresAt) return false;
    return Date.now() > Number(rec.expiresAt);
}

async function assignRecordingToStudent() {
    const studentId = document.getElementById("studentSelect").value;
    const title = document.getElementById("stuRecTitle").value.trim();
    const url = document.getElementById("stuRecUrl").value.trim();
    const active = document.getElementById("stuRecActive").checked;
    const sourceGrade = document.getElementById("sourceGradeSelect").value;

    if (!studentId) {
        alert("කරුණාකර ශිෂ්‍යයෙකු තෝරන්න!");
        return;
    }
    if (!title || !url) {
        alert("කරුණාකර Button Title සහ Video Link ඇතුළත් කරන්න!");
        return;
    }

    const timing = computeExpiryTimestamp();
    if (!timing) {
        alert("කරුණාකර වලංගු Expire Date & Time එකක් තෝරන්න!");
        return;
    }

    const payload = {
        title,
        url,
        sourceGrade,
        active,
        isLifetime: timing.isLifetime,
        expiresAt: timing.expiresAt,
        durationLabel: timing.durationLabel,
        assignedAt: Date.now(),
        assignedBy: "my-admin"
    };

    try {
        await push(ref(db, `users/${studentId}/unlockedRecordings`), payload);
        document.getElementById("stuRecTitle").value = "";
        document.getElementById("stuRecUrl").value = "";
        document.getElementById("oldRecordingSelect").value = "";
        alert(`${studentId} ශිෂ්‍යයාට recording එක සාර්ථකව activate කළා!`);
    } catch (e) {
        alert("Error: " + e.message);
    }
}

function listenStudentRecordings(studentId) {
    const listContainer = document.getElementById("studentRecordingsList");

    if (typeof unsubscribeStudentRecs === "function") {
        unsubscribeStudentRecs();
        unsubscribeStudentRecs = null;
    }

    if (!studentId) {
        listContainer.innerHTML = `<div class="text-center p-4 text-muted small">ශිෂ්‍යයෙකු තෝරන්න...</div>`;
        return;
    }

    unsubscribeStudentRecs = onValue(ref(db, `users/${studentId}/unlockedRecordings`), (snapshot) => {
        const recs = snapshot.val();
        listContainer.innerHTML = "";

        if (!recs) {
            listContainer.innerHTML = `<div class="text-center p-4 text-muted small">මෙම ශිෂ්‍යයාට තවම වෙනම recording activate කර නැත.</div>`;
            return;
        }

        Object.keys(recs).forEach(recKey => {
            const rec = recs[recKey];
            if (!rec) return;

            const expired = isExpired(rec);
            const effectivelyActive = Boolean(rec.active) && !expired;

            let statusBadge = `<span class="badge bg-success rounded-pill">Active Button</span>`;
            if (expired) {
                statusBadge = `<span class="badge bg-secondary rounded-pill">Expired</span>`;
            } else if (!rec.active) {
                statusBadge = `<span class="badge bg-danger rounded-pill">Disabled</span>`;
            }

            const expText = rec.isLifetime
                ? "♾️ Lifetime Access"
                : `Expires: ${rec.expiresAt ? new Date(rec.expiresAt).toLocaleString() : "-"}`;

            const watchHref = resolveWatchHref(rec.url || "#");
            const isExternal = watchHref.startsWith("http");

            const col = document.createElement("div");
            col.className = "col-md-6 mb-3";
            col.innerHTML = `
                <div class="card p-3 h-100 border bg-light rounded-4">
                    <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
                        <h6 class="fw-bold mb-0">${rec.title || ""}</h6>
                        ${statusBadge}
                    </div>
                    <p class="small text-muted text-truncate mb-1">${rec.url || ""}</p>
                    <p class="small ${expired ? 'text-danger fw-semibold' : 'text-primary'} mb-3">${expText}</p>
                    <div class="d-flex flex-wrap gap-2 mt-auto">
                        <a href="${watchHref}" ${isExternal ? 'target="_blank" rel="noopener noreferrer"' : ''} class="btn btn-outline-primary btn-sm rounded-pill ${!effectivelyActive ? 'disabled' : ''}">
                            <i class="bi bi-play-circle-fill"></i> Open
                        </a>
                        <button type="button" class="btn btn-outline-success btn-sm rounded-pill make-lifetime-btn" data-rec-key="${recKey}">
                            ♾️ Lifetime
                        </button>
                        <button type="button" class="btn btn-outline-warning btn-sm rounded-pill toggle-stu-rec-btn" data-rec-key="${recKey}" data-next-active="${!rec.active}">
                            ${rec.active ? 'Disable' : 'Enable'}
                        </button>
                        <button type="button" class="btn btn-outline-danger btn-sm rounded-pill remove-stu-rec-btn" data-rec-key="${recKey}">
                            <i class="bi bi-trash"></i>
                        </button>
                    </div>
                </div>`;
            listContainer.appendChild(col);
        });

        listContainer.querySelectorAll(".make-lifetime-btn").forEach(btn => {
            btn.addEventListener("click", async () => {
                const recKey = btn.dataset.recKey;
                await update(ref(db, `users/${studentId}/unlockedRecordings/${recKey}`), {
                    active: true,
                    isLifetime: true,
                    expiresAt: null,
                    durationLabel: "Lifetime"
                });
            });
        });

        listContainer.querySelectorAll(".toggle-stu-rec-btn").forEach(btn => {
            btn.addEventListener("click", async () => {
                const recKey = btn.dataset.recKey;
                const nextActive = btn.dataset.nextActive === "true";
                await update(ref(db, `users/${studentId}/unlockedRecordings/${recKey}`), {
                    active: nextActive
                });
            });
        });

        listContainer.querySelectorAll(".remove-stu-rec-btn").forEach(btn => {
            btn.addEventListener("click", async () => {
                if (confirm("මෙම student recording access එක ඉවත් කරන්නද?")) {
                    const recKey = btn.dataset.recKey;
                    await remove(ref(db, `users/${studentId}/unlockedRecordings/${recKey}`));
                }
            });
        });
    });
}