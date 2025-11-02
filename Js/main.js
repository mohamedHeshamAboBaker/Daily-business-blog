// Dark Mode Toggle
let darkMode = localStorage.getItem('darkMode') === 'true';

function toggleDarkMode() {
    darkMode = !darkMode;
    localStorage.setItem('darkMode', darkMode);
    applyDarkMode();
}

function applyDarkMode() {
    const body = document.body;
    const icon = document.querySelector('#light i');
    
    if (darkMode) {
        body.classList.add('dark-mode');
        icon.className = 'fas fa-sun';
    } else {
        body.classList.remove('dark-mode');
        icon.className = 'fas fa-moon';
    }
}

// Apply dark mode on page load
document.addEventListener('DOMContentLoaded', function() {
    applyDarkMode();
});

// Time Slot Management
function addTimeSlot() {
    const container = document.getElementById('timeSlotsContainer');
    const newSlot = document.createElement('div');
    newSlot.className = 'time-slot-row';
    newSlot.innerHTML = `
        <input type="time" class="form-control slot-start" required>
        <span class="time-separator">to</span>
        <input type="time" class="form-control slot-end" required>
        <button type="button" class="btn btn-danger btn-sm remove-slot" onclick="removeTimeSlot(this)">
            <i class="fas fa-times"></i>
        </button>
    `;
    container.appendChild(newSlot);
    updateRemoveButtons();
}

function removeTimeSlot(button) {
    const container = document.getElementById('timeSlotsContainer');
    if (container.children.length > 1) {
        button.parentElement.remove();
        updateRemoveButtons();
    }
}

function updateRemoveButtons() {
    const container = document.getElementById('timeSlotsContainer');
    const removeButtons = container.querySelectorAll('.remove-slot');
    removeButtons.forEach(btn => {
        btn.disabled = container.children.length <= 1;
    });
}

// Time Utility Functions
function timeToMinutes(timeString) {
    const [hours, minutes] = timeString.split(':').map(Number);
    return hours * 60 + minutes;
}

function minutesToTime(minutes) {
    const hours = Math.floor(minutes / 60) % 24;
    const mins = minutes % 60;
    return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

function formatDuration(hours) {
    const h = Math.floor(hours);
    const m = Math.round((hours - h) * 60);
    if (m === 0) return `${h}h`;
    return `${h}h ${m}m`;
}

// Schedule Generation
document.getElementById('scheduleForm').addEventListener('submit', function(e) {
    e.preventDefault();
    generateSchedule();
});

function generateSchedule() {
    // Get form values
    const wakeTime = document.getElementById('wakeTime').value;
    const bedTime = document.getElementById('bedTime').value;
    const nonStudyTime = parseFloat(document.getElementById('nonStudyTime').value);
    const totalStudyHours = parseFloat(document.getElementById('totalStudyHours').value);
    const studyStyle = document.querySelector('input[name="studyStyle"]:checked').value;
    
    // Get time slots
    const timeSlots = [];
    const slotRows = document.querySelectorAll('.time-slot-row');
    slotRows.forEach(row => {
        const start = row.querySelector('.slot-start').value;
        const end = row.querySelector('.slot-end').value;
        if (start && end) {
            timeSlots.push({ start, end });
        }
    });
    
    // Validate inputs
    const validation = validateInputs(wakeTime, bedTime, nonStudyTime, totalStudyHours, timeSlots);
    if (!validation.valid) {
        displayError(validation.message);
        return;
    }
    
    // Calculate schedule
    const schedule = calculateSchedule(wakeTime, bedTime, nonStudyTime, totalStudyHours, studyStyle, timeSlots);
    
    // Display schedule
    displaySchedule(schedule, totalStudyHours, nonStudyTime);
}

function validateInputs(wakeTime, bedTime, nonStudyTime, totalStudyHours, timeSlots) {
    if (!wakeTime || !bedTime) {
        return { valid: false, message: 'Please enter both wake-up time and bedtime.' };
    }
    
    if (timeSlots.length === 0) {
        return { valid: false, message: 'Please add at least one available time slot.' };
    }
    
    // Validate time slots
    for (let slot of timeSlots) {
        if (timeToMinutes(slot.end) <= timeToMinutes(slot.start)) {
            return { valid: false, message: 'End time must be after start time for all time slots.' };
        }
    }
    
    // Calculate available time in slots
    let totalSlotMinutes = 0;
    timeSlots.forEach(slot => {
        totalSlotMinutes += timeToMinutes(slot.end) - timeToMinutes(slot.start);
    });
    
    const totalSlotHours = totalSlotMinutes / 60;
    
    if (totalStudyHours > totalSlotHours) {
        return { 
            valid: false, 
            message: `Total study hours (${totalStudyHours}h) exceeds available time in slots (${formatDuration(totalSlotHours)}). Please adjust your time slots or reduce study hours.` 
        };
    }
    
    // Calculate awake time
    const wakeMinutes = timeToMinutes(wakeTime);
    const bedMinutes = timeToMinutes(bedTime);
    let awakeMinutes = bedMinutes - wakeMinutes;
    if (awakeMinutes < 0) awakeMinutes += 24 * 60;
    const awakeHours = awakeMinutes / 60;
    
    const requiredHours = nonStudyTime + totalStudyHours;
    if (requiredHours > awakeHours) {
        return { 
            valid: false, 
            message: `Total required time (${formatDuration(requiredHours)}) exceeds awake time (${formatDuration(awakeHours)}). Please adjust your schedule.` 
        };
    }
    
    return { valid: true };
}

function calculateSchedule(wakeTime, bedTime, nonStudyTime, totalStudyHours, studyStyle, timeSlots) {
    const schedule = [];
    let studyHoursRemaining = totalStudyHours * 60; // Convert to minutes
    
    // Sort time slots by start time
    timeSlots.sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start));
    
    if (studyStyle === 'consecutive') {
        // Sort by duration (longest first)
        const sortedSlots = [...timeSlots].sort((a, b) => {
            const durationA = timeToMinutes(a.end) - timeToMinutes(a.start);
            const durationB = timeToMinutes(b.end) - timeToMinutes(b.start);
            return durationB - durationA;
        });
        
        // Fill longest slots first
        for (let slot of sortedSlots) {
            if (studyHoursRemaining <= 0) break;
            
            const slotStart = timeToMinutes(slot.start);
            const slotEnd = timeToMinutes(slot.end);
            const slotDuration = slotEnd - slotStart;
            
            const studyDuration = Math.min(studyHoursRemaining, slotDuration);
            
            // Add study sessions with breaks
            const sessions = createStudySessionsWithBreaks(slotStart, studyDuration);
            schedule.push(...sessions);
            
            studyHoursRemaining -= studyDuration;
        }
    } else {
        // Intermittent: Break into 1-2 hour chunks
        const maxSessionMinutes = 120; // 2 hours max
        
        for (let slot of timeSlots) {
            if (studyHoursRemaining <= 0) break;
            
            const slotStart = timeToMinutes(slot.start);
            const slotEnd = timeToMinutes(slot.end);
            const slotDuration = slotEnd - slotStart;
            
            let currentTime = slotStart;
            
            while (currentTime < slotEnd && studyHoursRemaining > 0) {
                const remainingInSlot = slotEnd - currentTime;
                const sessionDuration = Math.min(studyHoursRemaining, maxSessionMinutes, remainingInSlot);
                
                // Add study sessions with breaks
                const sessions = createStudySessionsWithBreaks(currentTime, sessionDuration);
                schedule.push(...sessions);
                
                // Move to end of last session
                const lastSession = sessions[sessions.length - 1];
                currentTime = lastSession.endMinutes;
                
                studyHoursRemaining -= sessionDuration;
                
                // Add gap between sessions if there's room
                if (currentTime < slotEnd && studyHoursRemaining > 0) {
                    currentTime += 15; // 15 minute gap
                }
            }
        }
    }
    
    // Sort schedule by time
    schedule.sort((a, b) => a.startMinutes - b.startMinutes);
    
    return schedule;
}

function createStudySessionsWithBreaks(startMinutes, totalDuration) {
    const sessions = [];
    let currentTime = startMinutes;
    let remainingDuration = totalDuration;
    
    while (remainingDuration > 0) {
        // Study session: 60-90 minutes (or remaining duration)
        const studyDuration = Math.min(remainingDuration, 75); // Average of 60-90
        
        sessions.push({
            type: 'study',
            activity: 'Study Session',
            startMinutes: currentTime,
            endMinutes: currentTime + studyDuration,
            duration: studyDuration
        });
        
        currentTime += studyDuration;
        remainingDuration -= studyDuration;
        
        // Add break if there's more studying to do
        if (remainingDuration > 0) {
            const breakDuration = 12; // Average of 10-15 minutes
            
            sessions.push({
                type: 'break',
                activity: 'Break',
                startMinutes: currentTime,
                endMinutes: currentTime + breakDuration,
                duration: breakDuration
            });
            
            currentTime += breakDuration;
        }
    }
    
    return sessions;
}

function displaySchedule(schedule, totalStudyHours, nonStudyTime) {
    const output = document.getElementById('scheduleOutput');
    
    if (schedule.length === 0) {
        displayError('Unable to generate schedule. Please check your inputs.');
        return;
    }
    
    // Calculate actual study time
    let actualStudyMinutes = 0;
    let breakMinutes = 0;
    schedule.forEach(item => {
        if (item.type === 'study') actualStudyMinutes += item.duration;
        if (item.type === 'break') breakMinutes += item.duration;
    });
    
    // Create summary
    const summaryHTML = `
        <div class="schedule-summary">
            <div class="summary-card">
                <i class="fas fa-book"></i>
                <div class="value">${formatDuration(actualStudyMinutes / 60)}</div>
                <div class="label">Total Study Time</div>
            </div>
            <div class="summary-card">
                <i class="fas fa-coffee"></i>
                <div class="value">${formatDuration(breakMinutes / 60)}</div>
                <div class="label">Total Break Time</div>
            </div>
            <div class="summary-card">
                <i class="fas fa-calendar-day"></i>
                <div class="value">${schedule.length}</div>
                <div class="label">Total Activities</div>
            </div>
        </div>
    `;
    
    // Create table
    let tableHTML = `
        <table class="schedule-table">
            <thead>
                <tr>
                    <th>Time</th>
                    <th>Activity</th>
                    <th>Duration</th>
                </tr>
            </thead>
            <tbody>
    `;
    
    schedule.forEach(item => {
        const startTime = minutesToTime(item.startMinutes);
        const endTime = minutesToTime(item.endMinutes);
        const duration = formatDuration(item.duration / 60);
        
        let badgeClass = 'badge-study';
        let icon = 'fa-book';
        
        if (item.type === 'break') {
            badgeClass = 'badge-break';
            icon = 'fa-coffee';
        }
        
        tableHTML += `
            <tr>
                <td><strong>${startTime} - ${endTime}</strong></td>
                <td>
                    <span class="activity-badge ${badgeClass}">
                        <i class="fas ${icon}"></i>
                        ${item.activity}
                    </span>
                </td>
                <td>${duration}</td>
            </tr>
        `;
    });
    
    tableHTML += `
            </tbody>
        </table>
    `;
    
    output.innerHTML = summaryHTML + tableHTML;
}

function displayError(message) {
    const output = document.getElementById('scheduleOutput');
    output.innerHTML = `
        <div class="alert alert-danger">
            <i class="fas fa-exclamation-triangle"></i>
            <strong>Error:</strong> ${message}
        </div>
    `;
}
