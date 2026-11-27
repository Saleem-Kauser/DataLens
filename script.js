//initialize the elements and variable
const stud_name = document.getElementById("name");
const stud_mark = document.getElementById("mark");
const records = document.getElementById("records");
const submit = document.getElementById("submit"); //TEXT CONTENT MAY CHANGE BETWEEN ADD AND UPDATE IN WEB PAGE.
const record_count = document.getElementById("record_count");
const data_report = document.getElementById("data_report");
const clear = document.getElementById("clear");
const menu = document.getElementById("menuBtn");
const sidebar = document.getElementById("sidebar");
const sidebarBackdrop = document.getElementById("sidebarBackdrop");
const navLinks = document.querySelectorAll("nav a");
let currentEditSpan = null;
let currentEditObj = null;

const csvFile = document.getElementById("csvFile");

//file logs
let importLogs = JSON.parse(localStorage.getItem("import_logs")) || [];

//logs save function
function saveLogs() {
    localStorage.setItem("import_logs" ,  JSON.stringify(importLogs));  
}

//function render logs
function renderLogs () {
    data_report.innerHTML = "";
    importLogs.forEach((log) => {
        const logItem = document.createElement("div");
        logItem.textContent = `${log.fileName} - Imported : ${log.imported} | Duplicate : ${log.duplicate} | Invalid : ${log.invalid}`;
        data_report.appendChild(logItem);
    });
}

renderLogs();

//initialize the storage array
const data = localStorage.getItem("data");
let students;
if (data !== null) {
    students = JSON.parse(data);
    students.forEach((student) => {
        displayStudent(student);
    });
}
else {
    students = [];
}

//save function
function autoSave() {
    localStorage.setItem("data", JSON.stringify(students));
}

//insert function for csv file
function insert(row) {

    const name = row[0].trim();
    const rawmark = row[1].trim();
    if (rawmark === "") {
        return "invalid";
    }

    const mark = Number(rawmark);

    //validation
    if (name === "" ||
        Number.isNaN(mark) ||
        mark < 0 ||
        mark > 100
     ) {
            return "invalid";
    }

    //check for duplicates
    const hasDuplicate = students.some ( (student_obj) => 
                                            (student_obj.name === name && student_obj.mark === mark)
                                        );
    if (hasDuplicate) {
        return "duplicate";
    }

    //create the object and save
    const obj = {name, mark};
    students.push(obj);
    autoSave();

    displayStudent(obj);

    record_count.textContent = "Number of Records : " + students.length;

    return "imported";
}

//display function
function displayStudent(obj) {
    //create list only when after the validation
    const rec = document.createElement("li");
    rec.classList.add("record_item");
    
    //create the span tag for the details
    const details = document.createElement("span");
    details.textContent = obj.name + " : " + obj.mark;

    //create delete button
    const del = document.createElement("button");
    del.textContent = "DELETE";
    del.classList.add("btn-delete");

    //create the edit button
    const edit = document.createElement("button");
    edit.textContent = "EDIT";
    edit.classList.add("btn-edit");

    //create the div tag to enclose the buttons and apply space between them
    const btns = document.createElement("div");
    btns.classList.add("list-modification");
    btns.appendChild(edit);
    btns.appendChild(del);

    //append the elements
    rec.appendChild(details);
    rec.appendChild(btns)
    records.appendChild(rec);

    //refresh the text fields
    stud_name.value = "";
    stud_mark.value = "";

    //add functionality to del
    del.addEventListener("click", function() {

        if (currentEditSpan === details) {
            submit.textContent = "ADD";
            currentEditSpan = null;
            currentEditObj = null;
            stud_name.value = "";
            stud_mark.value = "";
        }

        const index = students.indexOf(obj);
        if (index > -1)
            students.splice(index, 1);

        rec.remove();
        record_count.textContent = "Number of Records : " + students.length;

        autoSave();

    });

    //add functionality to edit
    edit.addEventListener("click", function() {
        stud_name.value = obj.name;
        stud_mark.value = obj.mark;
        currentEditSpan = details;
        currentEditObj = obj;
        submit.textContent = "UPDATE";
    });
}

//set the default record count
record_count.textContent = "Number of Records : " + students.length;


//removes the validity error as soon as something is being typed
stud_name.addEventListener("input", function() {
    stud_name.setCustomValidity("");
});

stud_mark.addEventListener("input", function() {
    stud_mark.setCustomValidity("");
});

//submit button event handling
submit.addEventListener("click", function() {
    const name = stud_name.value.trim();
    const mark = Number(stud_mark.value);

    //initial validation
    if (name === "" ) {
        stud_name.setCustomValidity("Enter a valid student name:");
        stud_name.reportValidity();
        return;
    }

    if (!stud_mark.checkValidity() || 
        mark < 0 ||
        mark > 100) {
            stud_mark.setCustomValidity("Enter a valid Student mark:");
            stud_mark.reportValidity();
            return;
    }

    const row = [name , mark];


    //handle the edit button event
    if (currentEditSpan !== null) {
        currentEditSpan.textContent = name + " : " + mark;

        currentEditObj.name = name;
        currentEditObj.mark = mark;

        currentEditSpan = null;
        currentEditObj = null;

        stud_name.value = "";
        stud_mark.value = "";

        submit.textContent = "ADD";

        autoSave();

        return;
    }

    const result = insert(row);
    if (result === "duplicate") {
        stud_name.setCustomValidity("This exact Name and Mark already exist!");
        stud_name.reportValidity();
        return;
    }
});

clear.addEventListener("click" , function() {
    if (confirm("Are you sure? \nThis action cannot be undone.")) {
        records.innerHTML = "";
        students = [];
        autoSave();
        record_count.textContent = "Number of Records : 0";
        data_report.textContent = "";

        if (currentEditSpan !== null) {
            submit.textContent = "ADD";
            currentEditObj = null;
            currentEditSpan = null;
            stud_name.value = "";
            stud_mark.value = "";

        }

        importLogs =[];
        saveLogs();
        data_report.innerHTML = "";
        
    }
});

csvFile.addEventListener("change", function() {
    const file = csvFile.files[0];

    if (!file) {
        return;
    }

    if(!file.name.toLowerCase().endsWith(".csv")) {
        alert("Please select a CSV file.");
        csvFile.value = "";
        return;
    }

    const maxSize = 5 * 1024 * 1024;

    if(file.size > maxSize) {
        alert("File size must be less than 5 MB.");
        csvFile.value = "";
        return;
    }

    const reader = new FileReader();

    reader.onerror = function() {
        alert("Unable to read the selected file.");
    };

    reader.onload = function(event) {

        const fileContent = event.target.result;
        const records = fileContent.split("\n");

        const headers = records[0].split(",");
        const expectedColumns = headers.length;

        //counters
        let imported_count = 0;
        let invalid_count = 0;
        let duplicate_count = 0;

        for (let i = 1; i < records.length; i++) {
            if (records[i].trim() === ""){
                continue;
            }

            const row = records[i].split(",");

            if (row.length !== expectedColumns) {
                invalid_count++;
                continue;
            }
            
            const result = insert(row);
            if (result === "duplicate")
                duplicate_count++;
            else if (result === "imported")
                imported_count++;
            else if (result === "invalid")
                invalid_count++;
        }

        const newLog = {
            fileName : file.name,
            imported : imported_count,
            duplicate : duplicate_count,
            invalid : invalid_count
        }

        importLogs.push(newLog);
        saveLogs();
        renderLogs();

        csvFile.value = "";
    };
    reader.readAsText(file);

});

menu.addEventListener("click", function() {
    sidebar.classList.toggle("show");
    sidebarBackdrop.classList.toggle("show");
    document.body.classList.toggle("menu-open");
    menu.setAttribute("aria-expanded", sidebar.classList.contains("show"));
});

sidebarBackdrop.addEventListener("click", function() {
    sidebar.classList.remove("show");
    sidebarBackdrop.classList.remove("show");
    document.body.classList.remove("menu-open");
    menu.setAttribute("aria-expanded", sidebar.classList.contains("show"));
});

navLinks.forEach(function(link) {
    link.addEventListener("click", function() {
        sidebar.classList.remove("show");
        sidebarBackdrop.classList.remove("show");
        document.body.classList.remove("menu-open");
        menu.setAttribute("aria-expanded", sidebar.classList.contains("show"));
    });
});

document.addEventListener("keydown", function(event) {
    if (event.key === "Escape") {
        sidebar.classList.remove("show");
        sidebarBackdrop.classList.remove("show");
        document.body.classList.remove("menu-open");
        menu.setAttribute("aria-expanded", sidebar.classList.contains("show"));
    }
});