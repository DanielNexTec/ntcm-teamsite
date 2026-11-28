document.addEventListener("DOMContentLoaded", () => {
    const clock = document.getElementById("clock");
    const clockIn = document.getElementById("clockIn");
    const clockOut = document.getElementById("clockOut");
    const attendanceStatus = document.getElementById("attendanceStatus");

    let isClockedIn = false;
    let sessionStart = null;
    let timerInterval = null;

    // LIVE CLOCK
    function updateClock() {
        const now = new Date();

        clock.textContent = now.toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hour12: false
        });
    }

    updateClock();
    setInterval(updateClock, 1000);

    // CLOCK IN
    clockIn.addEventListener("click", () => {
        if (isClockedIn) return;

        isClockedIn = true;
        sessionStart = new Date();

        attendanceStatus.textContent = "ON DUTY";
        attendanceStatus.style.background = "#153d32";
        attendanceStatus.style.color = "#50d8a7";

        clockIn.disabled = true;
        clockOut.disabled = false;

        clockIn.textContent = "Clocked In";

        timerInterval = setInterval(updateSession, 1000);
        updateSession();

        showNotification("Attendance", "You have successfully clocked in.");
    });

    // CLOCK OUT
    clockOut.addEventListener("click", () => {
        if (!isClockedIn) return;

        const endTime = new Date();
        const duration = Math.floor((endTime - sessionStart) / 1000);

        const hours = Math.floor(duration / 3600);
        const minutes = Math.floor((duration % 3600) / 60);
        const seconds = duration % 60;

        clearInterval(timerInterval);

        isClockedIn = false;

        attendanceStatus.textContent = "OFF DUTY";
        attendanceStatus.style.background = "#342a1c";
        attendanceStatus.style.color = "#e6ae62";

        clockIn.disabled = false;
        clockOut.disabled = true;

        clockIn.textContent = "Clock In";
        clock.textContent = "00:00:00";

        showNotification(
            "Attendance",
            `You clocked out. Session duration: ${hours}h ${minutes}m ${seconds}s.`
        );

        sessionStart = null;
    });

    // SESSION TIMER
    function updateSession() {
        if (!sessionStart) return;

        const elapsed = Math.floor((new Date() - sessionStart) / 1000);

        const hours = String(Math.floor(elapsed / 3600)).padStart(2, "0");
        const minutes = String(Math.floor((elapsed % 3600) / 60)).padStart(2, "0");
        const seconds = String(elapsed % 60).padStart(2, "0");

        clock.textContent = `${hours}:${minutes}:${seconds}`;
    }

    // NOTIFICATIONS
    function showNotification(title, message) {
        const notification = document.createElement("div");

        notification.className = "toast-notification";

        notification.innerHTML = `
            <strong>${title}</strong>
            <p>${message}</p>
        `;

        Object.assign(notification.style, {
            position: "fixed",
            bottom: "25px",
            right: "25px",
            background: "#16243a",
            border: "1px solid #304665",
            borderRadius: "10px",
            padding: "16px 20px",
            color: "#edf3ff",
            zIndex: "9999",
            maxWidth: "320px",
            boxShadow: "0 10px 35px rgba(0,0,0,0.3)"
        });

        notification.querySelector("strong").style.fontSize = "13px";
        notification.querySelector("p").style.fontSize = "11px";
        notification.querySelector("p").style.color = "#9aaac0";
        notification.querySelector("p").style.marginTop = "6px";

        document.body.appendChild(notification);

        setTimeout(() => {
            notification.remove();
        }, 3500);
    }

    // SIDEBAR NAVIGATION
    const navLinks = document.querySelectorAll(".nav-link");

    navLinks.forEach(link => {
        link.addEventListener("click", () => {
            navLinks.forEach(item => item.classList.remove("active"));
            link.classList.add("active");
        });
    });

    // NOTIFICATION BUTTON
    const notificationButton = document.querySelector(".icon-button");

    if (notificationButton) {
        notificationButton.addEventListener("click", () => {
            showNotification(
                "Notifications",
                "You're all caught up! New updates will appear here."
            );
        });
    }

    console.log("NTCM TeamSite initialized.");
});