import { supabase } from "./supabase.js";

/* =========================================
   NTCM TEAMSITE — MAIN APPLICATION SCRIPT
========================================= */

console.log("[NTCM] TeamSite script loaded.");

const $ = (id) => document.getElementById(id);

let currentUser = null;
let currentProfile = null;
let activeAttendance = null;
let clockInterval = null;
let toastTimeout = null;
let startingApplication = false;

const managementRoles = [
    "Owner",
    "Director",
    "Administrator"
];

const pageNames = {
    overview: "Overview",
    attendance: "My Attendance",
    tasks: "My Tasks",
    projects: "Projects",
    tickets: "Support Tickets",
    departments: "Departments",
    employees: "Employee Directory",
    announcements: "Announcements",
    management: "Management",
    administration: "Administration"
};


/* =========================================
   DOM HELPERS
========================================= */

function setText(id, value) {
    const element = $(id);
    if (element) element.textContent = value ?? "";
}

function setHTML(id, value) {
    const element = $(id);
    if (element) element.innerHTML = value;
}

function setHidden(id, value) {
    const element = $(id);
    if (element) element.hidden = value;
}

function setDisabled(id, value) {
    const element = $(id);
    if (element) element.disabled = value;
}

function addListener(id, event, callback) {
    const element = $(id);

    if (element) {
        element.addEventListener(event, callback);
    } else {
        console.warn(`[NTCM] Missing HTML element: #${id}`);
    }
}

function showLoginMessage(message, type = "error") {
    const element = $("loginMessage");

    if (!element) {
        console.error("[NTCM] Login message element is missing:", message);
        return;
    }

    element.textContent = message;
    element.style.color =
        type === "success" ? "#22c55e" : "#ef4444";
    element.style.display = "block";
}


/* =========================================
   UTILITIES
========================================= */

function showToast(message) {
    const toast = $("toast");
    if (!toast) return;

    toast.textContent = message;
    toast.classList.add("show");

    clearTimeout(toastTimeout);

    toastTimeout = setTimeout(() => {
        toast.classList.remove("show");
    }, 3000);
}

function updateDate() {
    const element = $("currentDate");
    if (!element) return;

    element.textContent = new Date().toLocaleDateString(
        "en-IN",
        {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric"
        }
    );
}

function updateClock() {
    const element = $("clockDisplay");
    if (!element) return;

    element.textContent = new Date().toLocaleTimeString(
        "en-IN",
        { hour12: false }
    );
}

function formatDate(value) {
    if (!value) return "—";

    return new Date(value).toLocaleDateString(
        "en-IN",
        {
            day: "numeric",
            month: "short",
            year: "numeric"
        }
    );
}

function formatTime(value) {
    if (!value) return "—";

    return new Date(value).toLocaleTimeString(
        "en-IN",
        {
            hour: "2-digit",
            minute: "2-digit"
        }
    );
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function emptyRow(columns, message) {
    return `
        <tr>
            <td colspan="${columns}" class="empty-state">
                ${escapeHTML(message)}
            </td>
        </tr>
    `;
}

function emptyMessage(message) {
    return `
        <div class="empty-state">
            ${escapeHTML(message)}
        </div>
    `;
}


/* =========================================
   CLOCK
========================================= */

function startClock() {
    stopClock();

    updateClock();

    clockInterval = setInterval(updateClock, 1000);
}

function stopClock() {
    if (clockInterval) {
        clearInterval(clockInterval);
        clockInterval = null;
    }
}


/* =========================================
   EMPLOYEE PROFILE
========================================= */

async function loadProfile(user) {
    console.log("[NTCM] Loading employee profile:", user.id);

    const { data, error } = await supabase
        .from("employee_profiles")
        .select("*")
        .eq("id", user.id)
        .single();

    if (error) {
        console.error("[NTCM] Profile loading failed:", error);

        throw new Error(
            `Could not load employee profile: ${error.message} (${error.code})`
        );
    }

    if (!data) {
        throw new Error(
            "No employee profile is linked to this account."
        );
    }

    if (!data.is_active) {
        throw new Error(
            "Your employee account is currently inactive."
        );
    }

    currentProfile = data;

    const name = data.full_name || "Employee";
    const initial = name.charAt(0).toUpperCase();

    setText("sidebarName", name);
    setText("sidebarRole", data.role);
    setText("sidebarAvatar", initial);
    setText("topAvatar", initial);

    setText("welcomeName", name.split(" ")[0]);

    setText("profileName", name);
    setText("profileRole", data.role);
    setText("profileDepartment", data.department || "Unassigned");
    setText("profileStatus", "Active");

    setHidden(
        "managementNavigation",
        !managementRoles.includes(data.role)
    );

    console.log("[NTCM] Profile loaded successfully.");

    return data;
}


/* =========================================
   APPLICATION START
========================================= */

async function startApplication(user) {
    if (startingApplication) {
        console.warn("[NTCM] Application startup already running.");
        return;
    }

    startingApplication = true;

    try {
        currentUser = user;

        console.log("[NTCM] Starting application.");
        console.log("[NTCM] User:", user.email);
        console.log("[NTCM] UID:", user.id);

        // Verify employee profile first.
        await loadProfile(user);

        console.log("[NTCM] Employee profile verified.");

        // Display workspace.
        setHidden("loginPage", true);
        setHidden("app", false);

        updateDate();
        startClock();

        navigateTo("overview", false);

        // Load dashboard information.
        await loadDashboard();

        console.log("[NTCM] Application started successfully.");

    } catch (error) {
        console.error("[NTCM] APPLICATION ERROR:", error);

        stopClock();

        currentUser = null;
        currentProfile = null;

        setHidden("app", true);
        setHidden("loginPage", false);

        showLoginMessage(
            "Workspace error: " +
            (error.message || "Unknown error")
        );

        // Preserve the Supabase session for diagnosis.
        throw error;

    } finally {
        startingApplication = false;
    }
}


/* =========================================
   LOGIN
========================================= */

addListener("loginForm", "submit", async (event) => {
    event.preventDefault();

    const button = $("loginButton");

    if (!button || button.disabled) return;

    button.disabled = true;
    button.textContent = "Signing in...";

    showLoginMessage("");

    try {
        const email = $("email")?.value.trim();
        const password = $("password")?.value;

        if (!email || !password) {
            throw new Error(
                "Please enter your email and password."
            );
        }

        console.log("[NTCM] Authenticating with Supabase...");

        const { data, error } =
            await supabase.auth.signInWithPassword({
                email,
                password
            });

        if (error) {
            console.error("[NTCM] AUTH ERROR:", error);
            throw error;
        }

        if (!data?.user) {
            throw new Error(
                "Authentication succeeded, but no user was returned."
            );
        }

        console.log("[NTCM] Authentication successful.");
        console.log("[NTCM] Authenticated UID:", data.user.id);

        await startApplication(data.user);

    } catch (error) {
        console.error("[NTCM] LOGIN FAILED:", error);

        showLoginMessage(
            error.message || "Unable to sign in."
        );

    } finally {
        button.disabled = false;
        button.textContent = "Sign In";
    }
});


/* =========================================
   LOGOUT
========================================= */

addListener("logoutButton", "click", async () => {
    const button = $("logoutButton");

    if (button) button.disabled = true;

    try {
        const { error } = await supabase.auth.signOut();

        if (error) throw error;

        stopClock();

        currentUser = null;
        currentProfile = null;
        activeAttendance = null;

        setHidden("app", true);
        setHidden("loginPage", false);

        $("loginForm")?.reset();

        showToast("You have signed out.");

    } catch (error) {
        console.error("[NTCM] LOGOUT ERROR:", error);

        showToast(
            error.message || "Unable to sign out."
        );

    } finally {
        if (button) button.disabled = false;
    }
});


/* =========================================
   SESSION INITIALISATION
========================================= */

async function initialise() {
    console.log("[NTCM] Initialising TeamSite...");

    try {
        const { data, error } =
            await supabase.auth.getSession();

        if (error) throw error;

        if (data.session?.user) {
            console.log("[NTCM] Existing session found.");

            await startApplication(data.session.user);

        } else {
            console.log("[NTCM] No active session.");

            setHidden("app", true);
            setHidden("loginPage", false);
        }

    } catch (error) {
        console.error("[NTCM] SESSION ERROR:", error);

        setHidden("app", true);
        setHidden("loginPage", false);

        showLoginMessage(
            error.message || "Unable to restore your session."
        );
    }
}


/* =========================================
   AUTH STATE LISTENER
========================================= */

supabase.auth.onAuthStateChange((event) => {
    console.log("[NTCM] Auth event:", event);

    if (event === "SIGNED_OUT") {
        stopClock();

        currentUser = null;
        currentProfile = null;
        activeAttendance = null;

        setHidden("app", true);
        setHidden("loginPage", false);
    }
});


/* =========================================
   NAVIGATION
========================================= */

function navigateTo(page, loadData = true) {
    const allowedPages = [
        "overview",
        "attendance",
        "tasks",
        "projects",
        "tickets",
        "departments",
        "employees",
        "announcements"
    ];

    const isManagement =
        managementRoles.includes(currentProfile?.role);

    if (
        ["management", "administration"].includes(page) &&
        !isManagement
    ) {
        showToast(
            "You do not have permission to access this page."
        );
        return;
    }

    if (
        !allowedPages.includes(page) &&
        !["management", "administration"].includes(page)
    ) {
        return;
    }

    document.querySelectorAll(".page").forEach(section => {
        section.classList.remove("active");
    });

    document.querySelectorAll(".nav-item").forEach(button => {
        button.classList.remove("active");
    });

    const target = $(`page-${page}`);

    if (!target) {
        console.error("[NTCM] Missing page:", `page-${page}`);

        showToast(`Page not found: ${page}`);
        return;
    }

    target.classList.add("active");

    const navButton = document.querySelector(
        `.nav-item[data-page="${page}"]`
    );

    navButton?.classList.add("active");

    setText("currentPageName", pageNames[page] || page);

    $("sidebar")?.classList.remove("open");

    if (loadData) {
        loadPageData(page).catch(error => {
            console.error("[NTCM] PAGE ERROR:", error);
            showToast("Unable to load page information.");
        });
    }
}


/* =========================================
   ATTENDANCE
========================================= */

async function loadAttendance() {
    const { data, error } = await supabase
        .from("attendance")
        .select("*")
        .eq("employee_id", currentUser.id)
        .order("clock_in", { ascending: false })
        .limit(50);

    if (error) {
        console.error("[NTCM] ATTENDANCE ERROR:", error);
        showToast("Unable to load attendance.");
        return [];
    }

    const records = data || [];

    activeAttendance =
        records.find(record => !record.clock_out) || null;

    updateAttendanceInterface(records);

    return records;
}

function updateAttendanceInterface(records) {
    const active = activeAttendance;

    setText(
        "attendanceBadge",
        active ? "Currently working" : "Not clocked in"
    );

    setText(
        "attendanceInfo",
        active
            ? `Started at ${formatTime(active.clock_in)}`
            : "You haven't started your work session."
    );

    setDisabled("clockInButton", !!active);
    setDisabled("clockOutButton", !active);

    setText("statAttendance", active ? "Active" : "Off");

    setHTML(
        "attendanceTable",
        records.length
            ? records.map(record => {
                const duration = record.clock_out
                    ? Math.max(
                        0,
                        Math.round(
                            (
                                new Date(record.clock_out) -
                                new Date(record.clock_in)
                            ) / 60000
                        )
                    ) + " min"
                    : "In progress";

                return `
                    <tr>
                        <td>${formatDate(record.clock_in)}</td>
                        <td>${formatTime(record.clock_in)}</td>
                        <td>${formatTime(record.clock_out)}</td>
                        <td>${duration}</td>
                    </tr>
                `;
            }).join("")
            : emptyRow(4, "No attendance records yet.")
    );
}

addListener("clockInButton", "click", async () => {
    if (!currentUser || activeAttendance) return;

    setDisabled("clockInButton", true);

    const { error } = await supabase
        .from("attendance")
        .insert({
            employee_id: currentUser.id
        });

    if (error) {
        console.error("[NTCM] CLOCK IN ERROR:", error);
        showToast("Clock in failed: " + error.message);
        setDisabled("clockInButton", false);
        return;
    }

    showToast("You have clocked in successfully.");

    await loadAttendance();
});

addListener("clockOutButton", "click", async () => {
    if (!currentUser || !activeAttendance) return;

    setDisabled("clockOutButton", true);

    const { error } = await supabase
        .from("attendance")
        .update({
            clock_out: new Date().toISOString()
        })
        .eq("id", activeAttendance.id)
        .eq("employee_id", currentUser.id)
        .is("clock_out", null);

    if (error) {
        console.error("[NTCM] CLOCK OUT ERROR:", error);
        showToast("Clock out failed: " + error.message);
        setDisabled("clockOutButton", false);
        return;
    }

    showToast("You have clocked out successfully.");

    await loadAttendance();
});


/* =========================================
   TASKS
========================================= */

async function loadTasks() {
    const { data, error } = await supabase
        .from("tasks")
        .select("*")
        .or(
            `assigned_to.eq.${currentUser.id},created_by.eq.${currentUser.id}`
        )
        .order("created_at", { ascending: false });

    if (error) {
        console.error("[NTCM] TASK ERROR:", error);

        setHTML(
            "tasksList",
            emptyMessage("Unable to load tasks.")
        );

        return [];
    }

    const tasks = data || [];

    setText(
        "statTasks",
        tasks.filter(task => task.status !== "Completed").length
    );

    setHTML(
        "tasksList",
        tasks.length
            ? tasks.map(task => `
                <div class="list-item">
                    <strong>${escapeHTML(task.title)}</strong>
                    <p>${escapeHTML(task.status)} · ${escapeHTML(task.priority)}</p>
                    ${task.description
                        ? `<p>${escapeHTML(task.description)}</p>`
                        : ""}
                </div>
            `).join("")
            : emptyMessage("No tasks assigned yet.")
    );

    setHTML(
        "recentTasks",
        tasks.length
            ? tasks.slice(0, 4).map(task => `
                <div class="list-item">
                    <strong>${escapeHTML(task.title)}</strong>
                    <p>${escapeHTML(task.status)} · ${escapeHTML(task.priority)}</p>
                </div>
            `).join("")
            : emptyMessage("No recent tasks.")
    );

    return tasks;
}


/* =========================================
   PROJECTS
========================================= */

async function loadProjects() {
    const { data, error } = await supabase
        .from("projects")
        .select("*")
        .order("created_at", { ascending: false });

    if (error) {
        console.error("[NTCM] PROJECT ERROR:", error);

        setHTML(
            "projectsGrid",
            emptyMessage("Unable to load projects.")
        );

        return [];
    }

    const projects = data || [];

    setText("statProjects", projects.length);

    setHTML(
        "projectsGrid",
        projects.length
            ? projects.map(project => `
                <article class="info-card">
                    <div class="card-icon">▦</div>
                    <h3>${escapeHTML(project.name)}</h3>
                    <p>${escapeHTML(project.description || "No description available.")}</p>
                    <br>
                    <span class="badge">${escapeHTML(project.status)}</span>
                </article>
            `).join("")
            : emptyMessage("No projects available.")
    );

    return projects;
}


/* =========================================
   SUPPORT TICKETS
========================================= */

async function loadTickets() {
    const { data, error } = await supabase
        .from("tickets")
        .select("*")
        .order("created_at", { ascending: false });

    if (error) {
        console.error("[NTCM] TICKET ERROR:", error);

        setHTML(
            "ticketsTable",
            emptyRow(5, "Unable to load tickets.")
        );

        return [];
    }

    const tickets = data || [];

    setText(
        "statTickets",
        tickets.filter(
            ticket => !["Resolved", "Closed"].includes(ticket.status)
        ).length
    );

    setHTML(
        "ticketsTable",
        tickets.length
            ? tickets.map(ticket => `
                <tr>
                    <td><strong>${escapeHTML(ticket.subject)}</strong></td>
                    <td>${escapeHTML(ticket.client_name || "Unknown")}</td>
                    <td>${escapeHTML(ticket.priority)}</td>
                    <td>${escapeHTML(ticket.status)}</td>
                    <td>${formatDate(ticket.created_at)}</td>
                </tr>
            `).join("")
            : emptyRow(5, "No accessible tickets.")
    );

    return tickets;
}


/* =========================================
   DEPARTMENTS
========================================= */

async function loadDepartments() {
    const { data, error } = await supabase
        .from("departments")
        .select("*")
        .order("name");

    if (error) {
        console.error("[NTCM] DEPARTMENT ERROR:", error);

        setHTML(
            "departmentsGrid",
            emptyMessage("Unable to load departments.")
        );

        return [];
    }

    const departments = data || [];

    setHTML(
        "departmentsGrid",
        departments.length
            ? departments.map(department => `
                <article class="info-card">
                    <div class="card-icon">▤</div>
                    <h3>${escapeHTML(department.name)}</h3>
                    <p>${escapeHTML(department.description || "No description available.")}</p>
                </article>
            `).join("")
            : emptyMessage("No departments available.")
    );

    return departments;
}


/* =========================================
   EMPLOYEE DIRECTORY
========================================= */

async function loadEmployees() {
    const { data, error } = await supabase
        .from("employee_profiles")
        .select("id, email, full_name, role, department, is_active")
        .order("full_name");

    if (error) {
        console.error("[NTCM] EMPLOYEE DIRECTORY ERROR:", error);

        setHTML(
            "employeesTable",
            emptyRow(5, "Employee directory unavailable.")
        );

        return [];
    }

    const employees = data || [];

    setHTML(
        "employeesTable",
        employees.length
            ? employees.map(employee => `
                <tr>
                    <td><strong>${escapeHTML(employee.full_name || "Employee")}</strong></td>
                    <td>${escapeHTML(employee.email)}</td>
                    <td>${escapeHTML(employee.role)}</td>
                    <td>${escapeHTML(employee.department || "Unassigned")}</td>
                    <td>${employee.is_active ? "Active" : "Inactive"}</td>
                </tr>
            `).join("")
            : emptyRow(5, "No employee profiles available.")
    );

    setText("managementEmployees", employees.length);

    return employees;
}


/* =========================================
   ANNOUNCEMENTS
========================================= */

async function loadAnnouncements() {
    const { data, error } = await supabase
        .from("announcements")
        .select("*")
        .eq("is_published", true)
        .order("created_at", { ascending: false });

    if (error) {
        console.error("[NTCM] ANNOUNCEMENT ERROR:", error);

        setHTML(
            "announcementsList",
            emptyMessage("Unable to load announcements.")
        );

        return [];
    }

    const announcements = data || [];

    setHTML(
        "announcementsList",
        announcements.length
            ? announcements.map(item => `
                <article class="announcement-card">
                    <h3>${escapeHTML(item.title)}</h3>
                    <p>${escapeHTML(item.content)}</p>
                    <small>${formatDate(item.created_at)}</small>
                </article>
            `).join("")
            : emptyMessage("No announcements published yet.")
    );

    setHTML(
        "recentAnnouncements",
        announcements.length
            ? announcements.slice(0, 3).map(item => `
                <div class="list-item">
                    <strong>${escapeHTML(item.title)}</strong>
                    <p>${formatDate(item.created_at)}</p>
                </div>
            `).join("")
            : emptyMessage("No recent announcements.")
    );

    return announcements;
}


/* =========================================
   MANAGEMENT
========================================= */

async function loadManagement() {
    if (!managementRoles.includes(currentProfile?.role)) {
        return;
    }

    const results = await Promise.all([
        loadEmployees(),
        loadDepartments(),
        loadProjects(),
        loadTickets()
    ]);

    setText("managementEmployees", results[0].length);
    setText("managementDepartments", results[1].length);

    setText(
        "managementProjects",
        results[2].filter(project => project.status === "Active").length
    );

    setText(
        "managementTickets",
        results[3].filter(
            ticket => !["Resolved", "Closed"].includes(ticket.status)
        ).length
    );
}


/* =========================================
   DASHBOARD
========================================= */

async function loadDashboard() {
    await Promise.all([
        loadAttendance(),
        loadTasks(),
        loadProjects(),
        loadTickets(),
        loadAnnouncements()
    ]);
}


/* =========================================
   PAGE DATA
========================================= */

async function loadPageData(page) {
    switch (page) {
        case "overview":
            await loadDashboard();
            break;

        case "attendance":
            await loadAttendance();
            break;

        case "tasks":
            await loadTasks();
            break;

        case "projects":
            await loadProjects();
            break;

        case "tickets":
            await loadTickets();
            break;

        case "departments":
            await loadDepartments();
            break;

        case "employees":
            await loadEmployees();
            break;

        case "announcements":
            await loadAnnouncements();
            break;

        case "management":
        case "administration":
            await loadManagement();
            break;
    }
}


/* =========================================
   NAVIGATION EVENTS
========================================= */

document.querySelectorAll(".nav-item").forEach(button => {
    button.addEventListener("click", () => {
        navigateTo(button.dataset.page);
    });
});

document.querySelectorAll("[data-goto]").forEach(button => {
    button.addEventListener("click", () => {
        navigateTo(button.dataset.goto);
    });
});

addListener("menuButton", "click", () => {
    $("sidebar")?.classList.toggle("open");
});


/* =========================================
   EMPLOYEE CREATION
========================================= */

addListener("createEmployeeForm", "submit", async (event) => {
    event.preventDefault();

    const button = $("createEmployeeButton");
    const message = $("createEmployeeMessage");

    if (!button || !message) return;

    button.disabled = true;
    button.textContent = "Sending invitation...";
    message.textContent = "";

    try {
        const {
            data: { session },
            error: sessionError
        } = await supabase.auth.getSession();

        if (sessionError || !session) {
            throw new Error(
                "Your session has expired. Please sign in again."
            );
        }

        const employee = {
            full_name: $("newEmployeeName")?.value.trim(),
            email: $("newEmployeeEmail")?.value.trim(),
            role: $("newEmployeeRole")?.value,
            department: $("newEmployeeDepartment")?.value
        };

        if (
            !employee.full_name ||
            !employee.email ||
            !employee.role ||
            !employee.department
        ) {
            throw new Error(
                "Please complete all employee fields."
            );
        }

        const { data, error } = await supabase.functions.invoke(
            "create-employee",
            {
                body: employee
            }
        );

        if (error) throw error;

        if (!data?.ok) {
            throw new Error(
                data?.error || "Employee invitation failed."
            );
        }

        message.textContent =
            data.message || "Invitation sent successfully!";

        message.style.color = "#22c55e";

        $("createEmployeeForm").reset();

        showToast("Employee invitation sent.");

        await loadEmployees();

    } catch (error) {
        console.error("[NTCM] EMPLOYEE CREATION ERROR:", error);

        message.textContent =
            error.message || "Unable to send invitation.";

        message.style.color = "#ef4444";

    } finally {
        button.disabled = false;
        button.textContent = "Send Employee Invitation";
    }
});


/* =========================================
   APPLICATION BOOT
========================================= */

initialise();