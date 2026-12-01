import { supabase } from "./supabase.js";

const $ = (id) => document.getElementById(id);

let currentUser = null;
let currentProfile = null;
let activeAttendance = null;
let clockInterval = null;
let toastTimeout = null;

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


/* TOAST */

function showToast(message) {
    const toast = $("toast");

    toast.textContent = message;
    toast.classList.add("show");

    clearTimeout(toastTimeout);

    toastTimeout = setTimeout(() => {
        toast.classList.remove("show");
    }, 3000);
}


/* DATE */

function updateDate() {
    $("currentDate").textContent =
        new Date().toLocaleDateString("en-IN", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric"
        });
}


/* CLOCK */

function updateClock() {
    $("clockDisplay").textContent =
        new Date().toLocaleTimeString("en-IN", {
            hour12: false
        });
}


/* PAGE NAVIGATION */

function navigateTo(page) {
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

    const isManagement = managementRoles.includes(currentProfile?.role);

    if (
        ["management", "administration"].includes(page) &&
        !isManagement
    ) {
        showToast("You do not have permission to access this page.");
        return;
    }

    if (!allowedPages.includes(page) &&
        !["management", "administration"].includes(page)) {
        return;
    }

    document.querySelectorAll(".page").forEach(section => {
        section.classList.remove("active");
    });

    document.querySelectorAll(".nav-item").forEach(button => {
        button.classList.remove("active");
    });

    const target = $(`page-${page}`);

    if (!target) return;

    target.classList.add("active");

    const navButton = document.querySelector(
        `.nav-item[data-page="${page}"]`
    );

    if (navButton) {
        navButton.classList.add("active");
    }

    $("currentPageName").textContent =
        pageNames[page] || page;

    $("sidebar").classList.remove("open");

    loadPageData(page);
}


/* PROFILE */

async function loadProfile(user) {
    const { data, error } = await supabase
        .from("employee_profiles")
        .select("*")
        .eq("id", user.id)
        .single();

    if (error || !data) {
        throw new Error(
            "Your employee profile could not be loaded."
        );
    }

    if (!data.is_active) {
        await supabase.auth.signOut();

        throw new Error(
            "Your employee account is inactive."
        );
    }

    currentProfile = data;

    const name = data.full_name || "Employee";
    const initial = name.charAt(0).toUpperCase();

    $("sidebarName").textContent = name;
    $("sidebarRole").textContent = data.role;

    $("sidebarAvatar").textContent = initial;
    $("topAvatar").textContent = initial;

    $("welcomeName").textContent = name.split(" ")[0];

    $("profileName").textContent = name;
    $("profileRole").textContent = data.role;
    $("profileDepartment").textContent =
        data.department || "Unassigned";

    $("profileStatus").textContent = "Active";

    $("managementNavigation").hidden =
        !managementRoles.includes(data.role);
}


/* LOGIN */

$("loginForm").addEventListener("submit", async (event) => {
    event.preventDefault();

    const button = $("loginButton");

    button.disabled = true;
    button.textContent = "Signing in...";

    $("loginMessage").textContent = "";

    try {
        const email = $("email").value.trim();
        const password = $("password").value;

        const { data, error } =
            await supabase.auth.signInWithPassword({
                email,
                password
            });

        if (error) throw error;

        await startApplication(data.user);

    } catch (error) {
        $("loginMessage").textContent =
            error.message || "Unable to sign in.";

        await supabase.auth.signOut();

    } finally {
        button.disabled = false;
        button.textContent = "Sign In";
    }
});


/* LOGOUT */

$("logoutButton").addEventListener("click", async () => {
    const { error } = await supabase.auth.signOut();

    if (error) {
        showToast(error.message);
        return;
    }

    stopClock();

    currentUser = null;
    currentProfile = null;
    activeAttendance = null;

    $("app").hidden = true;
    $("loginPage").hidden = false;

    $("loginForm").reset();

    showToast("You have signed out.");
});


/* APPLICATION START */

async function startApplication(user) {
    try {
        currentUser = user;

        await loadProfile(user);

        $("loginPage").hidden = true;
        $("app").hidden = false;

        updateDate();
        updateClock();

        startClock();

        await loadDashboard();

        navigateTo("overview");

    } catch (error) {
        console.error(error);

        $("loginMessage").textContent =
            error.message || "Unable to load your workspace.";

        $("loginPage").hidden = false;
        $("app").hidden = true;

        await supabase.auth.signOut();
    }
}


/* AUTH INITIALISATION */

async function initialise() {
    const { data, error } = await supabase.auth.getSession();

    if (error) {
        showToast(error.message);
        return;
    }

    if (data.session) {
        await startApplication(data.session.user);
    }
}


/* AUTH STATE */

supabase.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT") {
        stopClock();

        currentUser = null;
        currentProfile = null;
        activeAttendance = null;

        $("app").hidden = true;
        $("loginPage").hidden = false;
    }
});


/* CLOCK TIMER */

function startClock() {
    stopClock();

    clockInterval = setInterval(updateClock, 1000);
}

function stopClock() {
    if (clockInterval) {
        clearInterval(clockInterval);
        clockInterval = null;
    }
}


/* DATABASE HELPERS */

function formatDate(value) {
    if (!value) return "—";

    return new Date(value).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric"
    });
}

function formatTime(value) {
    if (!value) return "—";

    return new Date(value).toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit"
    });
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
    return `<div class="empty-state">${escapeHTML(message)}</div>`;
}


/* ATTENDANCE */

async function loadAttendance() {
    const { data, error } = await supabase
        .from("attendance")
        .select("*")
        .eq("employee_id", currentUser.id)
        .order("clock_in", { ascending: false })
        .limit(50);

    if (error) {
        console.error(error);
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

    $("attendanceBadge").textContent =
        active ? "Currently working" : "Not clocked in";

    $("attendanceInfo").textContent =
        active
            ? `Started at ${formatTime(active.clock_in)}`
            : "You haven't started your work session.";

    $("clockInButton").disabled = !!active;
    $("clockOutButton").disabled = !active;

    $("statAttendance").textContent =
        active ? "Active" : "Off";

    $("attendanceTable").innerHTML =
        records.length
            ? records.map(record => {
                const duration = record.clock_out
                    ? Math.max(
                        0,
                        Math.round(
                            (new Date(record.clock_out) -
                            new Date(record.clock_in)) / 60000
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
            : emptyRow(4, "No attendance records yet.");
}


$("clockInButton").addEventListener("click", async () => {
    if (activeAttendance) return;

    const button = $("clockInButton");

    button.disabled = true;

    const { error } = await supabase
        .from("attendance")
        .insert({
            employee_id: currentUser.id
        });

    if (error) {
        showToast("Clock in failed: " + error.message);
        button.disabled = false;
        return;
    }

    showToast("You have clocked in successfully.");

    await loadAttendance();
});


$("clockOutButton").addEventListener("click", async () => {
    if (!activeAttendance) return;

    const button = $("clockOutButton");

    button.disabled = true;

    const { error } = await supabase
        .from("attendance")
        .update({
            clock_out: new Date().toISOString()
        })
        .eq("id", activeAttendance.id)
        .eq("employee_id", currentUser.id)
        .is("clock_out", null);

    if (error) {
        showToast("Clock out failed: " + error.message);
        button.disabled = false;
        return;
    }

    showToast("You have clocked out successfully.");

    await loadAttendance();
});


/* TASKS */

async function loadTasks() {
    const { data, error } = await supabase
        .from("tasks")
        .select("*")
        .or(
            `assigned_to.eq.${currentUser.id},created_by.eq.${currentUser.id}`
        )
        .order("created_at", { ascending: false });

    if (error) {
        console.error(error);

        $("tasksList").innerHTML =
            emptyMessage("Unable to load tasks.");

        return [];
    }

    const tasks = data || [];

    $("statTasks").textContent = tasks.filter(
        task => task.status !== "Completed"
    ).length;

    const html = tasks.length
        ? tasks.map(task => `
            <div class="list-item">
                <strong>${escapeHTML(task.title)}</strong>
                <p>
                    ${escapeHTML(task.status)}
                    · ${escapeHTML(task.priority)}
                </p>
                ${task.description
                    ? `<p>${escapeHTML(task.description)}</p>`
                    : ""}
            </div>
        `).join("")
        : emptyMessage("No tasks assigned yet.");

    $("tasksList").innerHTML = html;
    $("recentTasks").innerHTML =
        tasks.length
            ? tasks.slice(0, 4).map(task => `
                <div class="list-item">
                    <strong>${escapeHTML(task.title)}</strong>
                    <p>${escapeHTML(task.status)} · ${escapeHTML(task.priority)}</p>
                </div>
            `).join("")
            : emptyMessage("No recent tasks.");

    return tasks;
}


/* PROJECTS */

async function loadProjects() {
    const { data, error } = await supabase
        .from("projects")
        .select("*")
        .order("created_at", { ascending: false });

    if (error) {
        console.error(error);

        $("projectsGrid").innerHTML =
            emptyMessage("Unable to load projects.");

        return [];
    }

    const projects = data || [];

    $("statProjects").textContent = projects.length;

    $("projectsGrid").innerHTML =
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
            : emptyMessage("No projects available.");

    return projects;
}


/* TICKETS */

async function loadTickets() {
    const { data, error } = await supabase
        .from("tickets")
        .select("*")
        .order("created_at", { ascending: false });

    if (error) {
        console.error(error);

        $("ticketsTable").innerHTML =
            emptyRow(5, "Unable to load tickets.");

        return [];
    }

    const tickets = data || [];

    $("statTickets").textContent = tickets.filter(
        ticket => !["Resolved", "Closed"].includes(ticket.status)
    ).length;

    $("ticketsTable").innerHTML =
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
            : emptyRow(5, "No accessible tickets.");

    return tickets;
}


/* DEPARTMENTS */

async function loadDepartments() {
    const { data, error } = await supabase
        .from("departments")
        .select("*")
        .order("name");

    if (error) {
        console.error(error);

        $("departmentsGrid").innerHTML =
            emptyMessage("Unable to load departments.");

        return [];
    }

    const departments = data || [];

    $("departmentsGrid").innerHTML =
        departments.length
            ? departments.map(department => `
                <article class="info-card">
                    <div class="card-icon">▤</div>
                    <h3>${escapeHTML(department.name)}</h3>
                    <p>${escapeHTML(department.description || "No description available.")}</p>
                </article>
            `).join("")
            : emptyMessage("No departments available.");

    return departments;
}


/* EMPLOYEE DIRECTORY */

async function loadEmployees() {
    const { data, error } = await supabase
        .from("employee_profiles")
        .select("id, email, full_name, role, department, is_active")
        .order("full_name");

    if (error) {
        console.error(error);

        $("employeesTable").innerHTML =
            emptyRow(5, "Employee directory is unavailable for your account.");

        return [];
    }

    const employees = data || [];

    $("employeesTable").innerHTML =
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
            : emptyRow(5, "No employee profiles available.");

    $("managementEmployees").textContent = employees.length;

    return employees;
}


/* ANNOUNCEMENTS */

async function loadAnnouncements() {
    const { data, error } = await supabase
        .from("announcements")
        .select("*")
        .eq("is_published", true)
        .order("created_at", { ascending: false });

    if (error) {
        console.error(error);

        $("announcementsList").innerHTML =
            emptyMessage("Unable to load announcements.");

        return [];
    }

    const announcements = data || [];

    const html = announcements.length
        ? announcements.map(item => `
            <article class="announcement-card">
                <h3>${escapeHTML(item.title)}</h3>
                <p>${escapeHTML(item.content)}</p>
                <small>${formatDate(item.created_at)}</small>
            </article>
        `).join("")
        : emptyMessage("No announcements published yet.");

    $("announcementsList").innerHTML = html;

    $("recentAnnouncements").innerHTML =
        announcements.length
            ? announcements.slice(0, 3).map(item => `
                <div class="list-item">
                    <strong>${escapeHTML(item.title)}</strong>
                    <p>${formatDate(item.created_at)}</p>
                </div>
            `).join("")
            : emptyMessage("No recent announcements.");

    return announcements;
}


/* MANAGEMENT */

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

    $("managementEmployees").textContent = results[0].length;
    $("managementDepartments").textContent = results[1].length;
    $("managementProjects").textContent = results[2].filter(
        project => project.status === "Active"
    ).length;
    $("managementTickets").textContent = results[3].filter(
        ticket => !["Resolved", "Closed"].includes(ticket.status)
    ).length;
}


/* DASHBOARD */

async function loadDashboard() {
    await Promise.all([
        loadAttendance(),
        loadTasks(),
        loadProjects(),
        loadTickets(),
        loadAnnouncements()
    ]);
}


/* PAGE DATA */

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
            await loadManagement();
            break;
    }
}


/* NAVIGATION EVENTS */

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


$("menuButton").addEventListener("click", () => {
    $("sidebar").classList.toggle("open");
});


/* START */

initialise();
/* EMPLOYEE CREATION */

$("createEmployeeForm").addEventListener("submit", async (event) => {
    event.preventDefault();

    const button = $("createEmployeeButton");
    const message = $("createEmployeeMessage");

    button.disabled = true;
    button.textContent = "Sending invitation...";
    message.textContent = "";

    try {
        const {
            data: { session },
            error: sessionError
        } = await supabase.auth.getSession();

        if (sessionError || !session) {
            throw new Error("Your session has expired. Please sign in again.");
        }

        const employee = {
            full_name: $("newEmployeeName").value.trim(),
            email: $("newEmployeeEmail").value.trim(),
            role: $("newEmployeeRole").value,
            department: $("newEmployeeDepartment").value
        };

        const { data, error } = await supabase.functions.invoke(
            "create-employee",
            {
                body: employee
            }
        );

        if (error) throw error;
        if (!data?.ok) {
            throw new Error(data?.error || "Invitation failed.");
        }

        message.textContent =
            data.message || "Invitation sent successfully!";

        message.style.color = "#22c55e";

        $("createEmployeeForm").reset();

        showToast("Employee invitation sent.");

        await loadEmployees();

    } catch (error) {
        console.error("Employee creation:", error);

        message.textContent =
            error.message || "Unable to send invitation.";

        message.style.color = "#ef4444";

    } finally {
        button.disabled = false;
        button.textContent = "Send Employee Invitation";
    } 
});