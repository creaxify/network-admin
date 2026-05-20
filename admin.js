const scriptURL = "https://script.google.com/macros/s/AKfycbxr1wCVcShypf-P3xbaiVu4_lsl3e0woC0mUfaQCYaf2WUvkUSpvqi1PAStRt0qijZ7/exec";

let allData = [];
let currentSaveFilter = 'all';

document.addEventListener("DOMContentLoaded", () => {
    const loginForm = document.getElementById("loginForm");
    const loginWrapper = document.getElementById("loginWrapper");
    const adminWrapper = document.getElementById("adminWrapper");
    const loginError = document.getElementById("loginError");

    if (sessionStorage.getItem("adminLoggedIn") === "true") {
        loginWrapper.style.display = "none";
        adminWrapper.style.display = "flex";
        fetchData();
    }

    if (loginForm) {
        loginForm.addEventListener("submit", (e) => {
            e.preventDefault();
            const email = document.getElementById("loginEmail").value;
            const pass = document.getElementById("loginPassword").value;

            if (email === "info.creaxify@gmail.com" && pass === "@9400307729") {
                sessionStorage.setItem("adminLoggedIn", "true");
                loginWrapper.style.display = "none";
                adminWrapper.style.display = "flex";
                loginError.style.display = "none";
                fetchData();
            } else {
                loginError.style.display = "block";
            }
        });
    }

    // Event listeners for filters
    document.getElementById("searchInput").addEventListener("input", filterData);
    document.getElementById("serviceFilter").addEventListener("change", filterData);
    document.getElementById("skillFilter").addEventListener("change", filterData);
});

async function fetchData() {
    const tableBody = document.getElementById("tableBody");
    const loading = document.getElementById("loading");
    const table = document.getElementById("dataTable");

    loading.style.display = "flex";
    table.style.display = "none";

    try {
        const response = await fetch(scriptURL);
        const result = await response.json();
        
        if (result.status === "success") {
            // Sort data newest first
            allData = result.data.reverse();
            populateFilters();
            calculateStats();
            renderTable(allData);
        } else {
            loading.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> Error loading data: ${result.message}`;
        }
    } catch (error) {
        console.error("Error fetching data:", error);
        loading.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> Error loading data. Ensure the Google Script allows GET requests.`;
    }
}

function populateFilters() {
    const serviceFilter = document.getElementById("serviceFilter");
    const skillFilter = document.getElementById("skillFilter");
    
    let uniqueServices = new Set();
    let uniqueSkills = new Set();

    allData.forEach(row => {
        // Find the correct property name for services based on Apps Script output
        // It converts headers to lowercase with underscores
        const srvText = row.services_pricing || row.services___pricing || row["services_&_pricing"] || row["services___pricing"] || "";
        const srvLines = srvText.split('\n');
        srvLines.forEach(line => {
            const parts = line.split(':');
            if(parts.length > 0 && parts[0].trim() !== '') {
                uniqueServices.add(parts[0].replace('▪️', '').replace(/\*/g, '').trim());
            }
        });

        // Parse skills
        const skillsText = row.skills || "";
        const skills = skillsText.split(',').map(s => s.trim()).filter(s => s !== '' && s !== 'None');
        skills.forEach(s => uniqueSkills.add(s));
    });

    // Reset dropdowns
    serviceFilter.innerHTML = '<option value="">All Services</option>';
    skillFilter.innerHTML = '<option value="">All Skills</option>';

    Array.from(uniqueServices).sort().forEach(service => {
        serviceFilter.innerHTML += `<option value="${service}">${service}</option>`;
    });

    Array.from(uniqueSkills).sort().forEach(skill => {
        skillFilter.innerHTML += `<option value="${skill}">${skill}</option>`;
    });
}

function calculateStats() {
    document.getElementById("totalCount").textContent = allData.length;
    
    // Get saved timestamps from localStorage
    const savedTimestamps = JSON.parse(localStorage.getItem('savedFreelancerContacts') || '[]');
    
    let savedCount = 0;
    let unsavedCount = 0;

    allData.forEach(row => {
        if (savedTimestamps.includes(row.timestamp)) {
            savedCount++;
        } else {
            unsavedCount++;
        }
    });

    document.getElementById("savedCount").textContent = savedCount;
    document.getElementById("unsavedCount").textContent = unsavedCount;
}

function exportVCF() {
    const savedTimestamps = JSON.parse(localStorage.getItem('savedFreelancerContacts') || '[]');
    
    // We want to export unsaved contacts. Because allData is reversed (newest first),
    // let's reverse it back for export so Freelancer 1 is the oldest unsaved.
    const unsavedData = [...allData].reverse().filter(row => !savedTimestamps.includes(row.timestamp));
    
    if (unsavedData.length === 0) {
        alert("No new contacts to export.");
        return;
    }

    let vcfContent = "";
    let index = savedTimestamps.length + 1;

    unsavedData.forEach(row => {
        const name = row.name || "Unknown";
        const place = row.place || "";
        let phone = row.whatsapp ? String(row.whatsapp).replace(/\D/g,'') : "";
        
        if (phone) {
            const contactName = `Freelancer ${index} ${name} ${place}`.trim();
            vcfContent += `BEGIN:VCARD\nVERSION:3.0\nFN:${contactName}\nTEL;TYPE=CELL:${phone}\nEND:VCARD\n`;
            
            // Mark as saved
            savedTimestamps.push(row.timestamp);
            index++;
        }
    });

    if (vcfContent === "") {
        alert("No valid phone numbers found to export.");
        return;
    }

    // Save back to localStorage
    localStorage.setItem('savedFreelancerContacts', JSON.stringify(savedTimestamps));
    
    // Create and download file
    const blob = new Blob([vcfContent], { type: "text/vcard" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Freelancers_Contacts_${new Date().toLocaleDateString().replace(/\//g, '-')}.vcf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    // Update stats
    calculateStats();
    alert(`${unsavedData.length} Contacts exported successfully!`);
}

function exportCSV() {
    const savedTimestamps = JSON.parse(localStorage.getItem('savedFreelancerContacts') || '[]');
    
    // We want to export SAVED contacts, as per user request: "download all saved contact into csv file"
    const savedData = [...allData].reverse().filter(row => savedTimestamps.includes(row.timestamp));
    
    if (savedData.length === 0) {
        alert("No saved contacts available to export.");
        return;
    }

    let csvContent = "Date,Name,Place,WhatsApp,Services,Skills,Portfolio,Behance,LinkedIn,Instagram\n";

    savedData.forEach(row => {
        const escapeCSV = (str) => `"${String(str || "").replace(/"/g, '""')}"`;
        
        let dateStr = row.timestamp;
        try {
            const d = new Date(row.timestamp);
            if (!isNaN(d.getTime())) dateStr = d.toLocaleDateString();
        } catch(e) {}

        const srvText = row.services_pricing || row.services___pricing || row["services_&_pricing"] || row["services___pricing"] || "";
        
        const rowData = [
            escapeCSV(dateStr),
            escapeCSV(row.name),
            escapeCSV(row.place),
            escapeCSV(row.whatsapp ? String(row.whatsapp).replace(/\D/g,'') : ""),
            escapeCSV(srvText.replace(/\n/g, ' | ')),
            escapeCSV(row.skills),
            escapeCSV(row.portfolio),
            escapeCSV(row.behance),
            escapeCSV(row.linkedin),
            escapeCSV(row.instagram)
        ];
        
        csvContent += rowData.join(",") + "\n";
    });

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Saved_Contacts_${new Date().toLocaleDateString().replace(/\//g, '-')}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

function renderTable(data) {
    const tableBody = document.getElementById("tableBody");
    const loading = document.getElementById("loading");
    const table = document.getElementById("dataTable");

    tableBody.innerHTML = "";

    if (data.length === 0) {
        tableBody.innerHTML = `<tr><td colspan="7" style="text-align: center; padding: 30px;">No freelancers match your filters.</td></tr>`;
    } else {
        data.forEach(row => {
            // Format date safely
            let dateStr = row.timestamp;
            try {
                const d = new Date(row.timestamp);
                if (!isNaN(d.getTime())) {
                    dateStr = d.toLocaleDateString();
                }
            } catch(e) {}
            
            // Format services
            const srvText = row.services_pricing || row.services___pricing || row["services_&_pricing"] || row["services___pricing"] || "";
            const formattedServices = srvText.split('\n').map(line => {
                if(!line.trim()) return '';
                return `<div class="service-item">${line.replace('▪️', '').replace(/\*/g, '').trim()}</div>`;
            }).join('');

            // Format skills
            const skillsText = row.skills || "";
            const formattedSkills = skillsText.split(',').map(s => {
                const sk = s.trim();
                return sk && sk !== 'None' ? `<span class="chip">${sk}</span>` : '';
            }).join('');

            // Format links
            const pt = row.portfolio && row.portfolio !== 'N/A' && row.portfolio !== '' ? `<a href="${row.portfolio.startsWith('http') ? row.portfolio : 'https://'+row.portfolio}" target="_blank" class="link-icon" title="Portfolio"><i class="fa-solid fa-globe"></i></a>` : '';
            const be = row.behance && row.behance !== 'N/A' && row.behance !== '' ? `<a href="${row.behance.startsWith('http') ? row.behance : 'https://'+row.behance}" target="_blank" class="link-icon" title="Behance"><i class="fa-brands fa-behance"></i></a>` : '';
            const li = row.linkedin && row.linkedin !== 'N/A' && row.linkedin !== '' ? `<a href="${row.linkedin.startsWith('http') ? row.linkedin : 'https://'+row.linkedin}" target="_blank" class="link-icon" title="LinkedIn"><i class="fa-brands fa-linkedin"></i></a>` : '';
            const ig = row.instagram && row.instagram !== 'N/A' && row.instagram !== '' ? `<a href="${row.instagram.startsWith('http') ? row.instagram : 'https://'+row.instagram}" target="_blank" class="link-icon" title="Instagram"><i class="fa-brands fa-instagram"></i></a>` : '';

            const waNum = row.whatsapp ? String(row.whatsapp).replace(/\D/g,'') : '';
            const waLink = waNum ? `<a href="https://wa.me/${waNum}" target="_blank" class="wa-link"><i class="fa-brands fa-whatsapp"></i> ${row.whatsapp}</a>` : '-';

            const tr = document.createElement("tr");
            tr.innerHTML = `
                <td>${dateStr}</td>
                <td><strong>${row.name || '-'}</strong></td>
                <td>${row.place || '-'}</td>
                <td>${waLink}</td>
                <td class="td-services">${formattedServices}</td>
                <td class="td-skills">${formattedSkills}</td>
                <td>
                    <div class="links-grid">
                        ${pt} ${be} ${li} ${ig}
                    </div>
                </td>
            `;
            tableBody.appendChild(tr);
        });
    }

    loading.style.display = "none";
    table.style.display = "table";
}

function filterData() {
    const searchTerm = document.getElementById("searchInput").value.toLowerCase();
    const serviceFilter = document.getElementById("serviceFilter").value;
    const skillFilter = document.getElementById("skillFilter").value;
    const savedTimestamps = JSON.parse(localStorage.getItem('savedFreelancerContacts') || '[]');

    const filtered = allData.filter(row => {
        const namePlace = ((row.name || '') + ' ' + (row.place || '')).toLowerCase();
        const srvText = (row.services_pricing || row.services___pricing || row["services_&_pricing"] || row["services___pricing"] || "");
        const skText = (row.skills || "");

        const matchesSearch = namePlace.includes(searchTerm);
        const matchesService = serviceFilter === "" || srvText.includes(serviceFilter);
        const matchesSkill = skillFilter === "" || skText.includes(skillFilter);
        
        let matchesSaveStatus = true;
        if (currentSaveFilter === 'saved') {
            matchesSaveStatus = savedTimestamps.includes(row.timestamp);
        } else if (currentSaveFilter === 'unsaved') {
            matchesSaveStatus = !savedTimestamps.includes(row.timestamp);
        }

        return matchesSearch && matchesService && matchesSkill && matchesSaveStatus;
    });

    renderTable(filtered);
}

function setSaveFilter(filterType) {
    currentSaveFilter = filterType;
    
    // Update UI active state
    document.getElementById('cardAll').classList.remove('active');
    document.getElementById('cardSaved').classList.remove('active');
    document.getElementById('cardUnsaved').classList.remove('active');
    
    if (filterType === 'all') document.getElementById('cardAll').classList.add('active');
    if (filterType === 'saved') document.getElementById('cardSaved').classList.add('active');
    if (filterType === 'unsaved') document.getElementById('cardUnsaved').classList.add('active');
    
    filterData();
}
