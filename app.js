/* ==========================================================================
   🏫 우당탕탕 랜덤 자리 뽑기 - JavaScript Application Logic
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  
  // --- 1. App State ---
  const state = {
    students: [],       // { id: string, name: string, isAbsent: boolean, isLocked: boolean, seatId: number|null }
    layout: {
      rows: 5,
      cols: 6,
      aisles: []        // Array of 0-based cell indices that are corridors
    },
    seats: {},          // Map of cellIndex (number) -> studentId (string)
    activeMode: 'instant', // 'instant' | 'roulette' | 'card' | 'box'
    editMode: 'normal',   // 'normal' (lock/select) | 'aisle' (toggle corridors)
    theme: 'dark',
    
    // Auxiliary state for step-by-step drawing
    unassignedStudents: [],
    emptySeatIndices: [],
    currentRouletteIndex: 0,
    rouletteAssignMap: {} // cellIndex -> studentId (precalculated during shuffle trigger)
  };

  // --- 2. DOM Elements ---
  const el = {
    // Sidebar Elements
    sidebar: document.getElementById('sidebar'),
    sidebarToggle: document.getElementById('sidebar-toggle'),
    themeToggle: document.getElementById('theme-toggle'),
    studentTextarea: document.getElementById('student-textarea'),
    btnSaveStudents: document.getElementById('btn-save-students'),
    btnClearStudents: document.getElementById('btn-clear-students'),
    btnImportCsv: document.getElementById('btn-import-csv'),
    csvFileInput: document.getElementById('csv-file-input'),
    btnExportCsv: document.getElementById('btn-export-csv'),
    activeCount: document.getElementById('active-count'),
    totalCount: document.getElementById('total-count'),
    btnToggleAllExclusions: document.getElementById('btn-toggle-all-exclusions'),
    studentList: document.getElementById('student-list'),
    
    inputCols: document.getElementById('input-cols'),
    inputRows: document.getElementById('input-rows'),
    layoutEditModeRadio: document.getElementsByName('layout-edit-mode'),
    
    // Main Panel Elements
    modeTabs: document.querySelectorAll('.mode-tab'),
    btnExportImage: document.getElementById('btn-export-image'),
    btnPrint: document.getElementById('btn-print'),
    classroomGrid: document.getElementById('classroom-grid'),
    btnShuffle: document.getElementById('btn-shuffle'),
    btnResetSeats: document.getElementById('btn-reset-seats'),
    
    // Roulette Overlay Elements
    rouletteOverlay: document.getElementById('roulette-overlay'),
    btnCloseRoulette: document.getElementById('btn-close-roulette'),
    rouletteCurrentSeat: document.getElementById('roulette-current-seat'),
    spinnerTrack: document.getElementById('spinner-track'),
    btnStartRouletteSpin: document.getElementById('btn-start-roulette-spin'),
    
    // Lucky Draw Overlay Elements
    boxOverlay: document.getElementById('box-overlay'),
    btnCloseBox: document.getElementById('btn-close-box'),
    boxGrid: document.getElementById('box-grid'),
    btnAutoOpenBoxes: document.getElementById('btn-auto-open-boxes')
  };

  // Initialize Lucide Icons
  lucide.createIcons();

  // --- 3. LocalStorage & Initialization ---
  function loadFromLocalStorage() {
    // Load theme
    const savedTheme = localStorage.getItem('seat_picker_theme');
    if (savedTheme) {
      state.theme = savedTheme;
      document.documentElement.setAttribute('data-theme', savedTheme);
    }
    
    // Load students
    const savedStudents = localStorage.getItem('seat_picker_students');
    if (savedStudents) {
      state.students = JSON.parse(savedStudents);
      // Synchronize text area with names
      updateTextareaFromState();
    } else {
      // Default demo list
      const demoNames = ["강민준", "김서준", "이도윤", "예준", "시우", "하준", "주원", "지호", "지후", "준우", "서연", "서윤", "지우", "서현", "하은", "하윤", "민서", "지아", "윤서", "지안", "채원", "김태희", "박보검", "송중기", "수지", "아이유"];
      state.students = demoNames.map((name, i) => ({
        id: 'std_' + Date.now() + '_' + i,
        name: name,
        isAbsent: false,
        isLocked: false,
        seatId: null
      }));
      updateTextareaFromState();
      saveStudentsToLocalStorage();
    }

    // Load layout
    const savedLayout = localStorage.getItem('seat_picker_layout');
    if (savedLayout) {
      state.layout = JSON.parse(savedLayout);
      el.inputCols.value = state.layout.cols;
      el.inputRows.value = state.layout.rows;
    }

    // Load seat assignments
    const savedSeats = localStorage.getItem('seat_picker_seats');
    if (savedSeats) {
      state.seats = JSON.parse(savedSeats);
    }
  }

  function saveStudentsToLocalStorage() {
    localStorage.setItem('seat_picker_students', JSON.stringify(state.students));
  }

  function saveLayoutToLocalStorage() {
    localStorage.setItem('seat_picker_layout', JSON.stringify(state.layout));
  }

  function saveSeatsToLocalStorage() {
    localStorage.setItem('seat_picker_seats', JSON.stringify(state.seats));
  }

  // --- 4. Student Management Functions ---
  function updateTextareaFromState() {
    el.studentTextarea.value = state.students.map(s => s.name).join('\n');
  }

  function renderStudentList() {
    el.studentList.innerHTML = '';
    
    if (state.students.length === 0) {
      el.studentList.innerHTML = `<p class="empty-state">등록된 학생이 없습니다.</p>`;
      el.activeCount.textContent = '0';
      el.totalCount.textContent = '0';
      return;
    }

    const activeList = state.students.filter(s => !s.isAbsent);
    el.activeCount.textContent = activeList.length;
    el.totalCount.textContent = state.students.length;

    state.students.forEach(student => {
      const item = document.createElement('div');
      item.className = `student-item ${student.isAbsent ? 'excluded' : ''}`;
      
      item.innerHTML = `
        <div class="student-item-left">
          <input type="checkbox" ${!student.isAbsent ? 'checked' : ''} data-id="${student.id}">
          <span class="student-item-name">${student.name}</span>
          ${student.isLocked ? '<i data-lucide="lock" style="width:12px;height:12px;color:var(--color-warning);"></i>' : ''}
        </div>
        <button class="student-delete-btn" data-id="${student.id}" title="삭제">
          <i data-lucide="x"></i>
        </button>
      `;

      // Checkbox Change Event
      item.querySelector('input[type="checkbox"]').addEventListener('change', (e) => {
        student.isAbsent = !e.target.checked;
        if (student.isAbsent) {
          // If excluded, unlock from any locked seats
          student.isLocked = false;
          removeStudentFromSeats(student.id);
        }
        saveStudentsToLocalStorage();
        renderStudentList();
        renderClassroomGrid();
      });

      // Click name to toggle exclusion
      item.querySelector('.student-item-left').addEventListener('click', (e) => {
        if (e.target.tagName !== 'INPUT') {
          const cb = item.querySelector('input[type="checkbox"]');
          cb.checked = !cb.checked;
          cb.dispatchEvent(new Event('change'));
        }
      });

      // Delete Button Event
      item.querySelector('.student-delete-btn').addEventListener('click', () => {
        state.students = state.students.filter(s => s.id !== student.id);
        removeStudentFromSeats(student.id);
        saveStudentsToLocalStorage();
        updateTextareaFromState();
        renderStudentList();
        renderClassroomGrid();
      });

      el.studentList.appendChild(item);
    });
    
    lucide.createIcons();
  }

  function removeStudentFromSeats(studentId) {
    // Clear seat assignments for this student
    for (let key in state.seats) {
      if (state.seats[key] === studentId) {
        delete state.seats[key];
      }
    }
    saveSeatsToLocalStorage();
  }

  // --- 5. Grid Rendering & Layout Functions ---
  function renderClassroomGrid() {
    const cols = parseInt(el.inputCols.value);
    const rows = parseInt(el.inputRows.value);
    
    state.layout.cols = cols;
    state.layout.rows = rows;
    saveLayoutToLocalStorage();

    el.classroomGrid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
    el.classroomGrid.innerHTML = '';

    const totalCells = rows * cols;
    for (let i = 0; i < totalCells; i++) {
      const row = Math.floor(i / cols) + 1;
      const col = (i % cols) + 1;
      
      const cell = document.createElement('div');
      cell.className = 'seat-cell';
      cell.dataset.index = i;
      
      // Add row/col coordinates label
      const seatNum = document.createElement('span');
      seatNum.className = 'seat-number';
      seatNum.textContent = `${col}분단 ${row}열`;
      cell.appendChild(seatNum);

      // Check if this index is configured as an Aisle (corridor)
      if (state.layout.aisles.includes(i)) {
        cell.classList.add('aisle');
      } else {
        // If not aisle, check if a student sits here
        const studentId = state.seats[i];
        const student = state.students.find(s => s.id === studentId);

        if (student && !student.isAbsent) {
          // Check if Card Flip mode is active (and NOT in print or preview state)
          if (state.activeMode === 'card') {
            cell.classList.add('card-mode');
            
            // Render card flip structure
            cell.innerHTML = `
              <div class="seat-card-inner">
                <div class="card-front">
                  <i data-lucide="help-circle"></i>
                </div>
                <div class="card-back">
                  <span class="seat-number">${col}분단 ${row}열</span>
                  <span class="seat-student-name">${student.name}</span>
                  <div class="lock-badge"><i data-lucide="lock" style="width:14px;height:14px;"></i></div>
                </div>
              </div>
            `;
            
            // Add flipped class if it was already flipped, otherwise add click event
            const isFlipped = cell.classList.contains('flipped') || localStorage.getItem(`flipped_seat_${i}`) === 'true';
            if (isFlipped) {
              cell.classList.add('flipped');
            }
            
            cell.addEventListener('click', () => {
              if (state.editMode === 'aisle') {
                toggleAisle(i);
              } else {
                cell.classList.toggle('flipped');
                localStorage.setItem(`flipped_seat_${i}`, cell.classList.contains('flipped'));
              }
            });
            
          } else {
            // Normal text name rendering
            cell.classList.add('placed');
            const nameSpan = document.createElement('span');
            nameSpan.className = 'seat-student-name';
            nameSpan.textContent = student.name;
            cell.appendChild(nameSpan);

            // Add Lock Icon container
            const lockBadge = document.createElement('div');
            lockBadge.className = 'lock-badge';
            lockBadge.innerHTML = '<i data-lucide="lock" style="width:14px;height:14px;"></i>';
            cell.appendChild(lockBadge);

            if (student.isLocked) {
              cell.classList.add('locked');
            }
          }
        } else {
          // Empty seat cell
          cell.classList.add('empty');
          const nameSpan = document.createElement('span');
          nameSpan.className = 'seat-student-name';
          nameSpan.textContent = '비어 있음';
          cell.appendChild(nameSpan);
        }
      }

      // Add click behavior depending on current Edit Mode
      cell.addEventListener('click', (e) => {
        if (state.editMode === 'aisle') {
          toggleAisle(i);
        } else if (state.activeMode !== 'card') {
          // In normal mode: Click to toggle Lock if occupied, or assign student if empty
          handleNormalSeatClick(i, cell);
        }
      });

      el.classroomGrid.appendChild(cell);
    }

    lucide.createIcons();
  }

  function toggleAisle(index) {
    const aisleIdx = state.layout.aisles.indexOf(index);
    if (aisleIdx > -1) {
      // Remove from aisles
      state.layout.aisles = state.layout.aisles.filter(i => i !== index);
    } else {
      // Add to aisles, and eject any student assigned there
      state.layout.aisles.push(index);
      const studentId = state.seats[index];
      if (studentId) {
        const student = state.students.find(s => s.id === studentId);
        if (student) {
          student.isLocked = false;
          student.seatId = null;
        }
        delete state.seats[index];
      }
    }
    saveLayoutToLocalStorage();
    saveStudentsToLocalStorage();
    saveSeatsToLocalStorage();
    renderClassroomGrid();
    renderStudentList();
  }

  function handleNormalSeatClick(index, cellElement) {
    const studentId = state.seats[index];
    
    if (studentId) {
      // Seat is occupied -> Toggle Lock State
      const student = state.students.find(s => s.id === studentId);
      if (student) {
        student.isLocked = !student.isLocked;
        student.seatId = student.isLocked ? index : null;
        saveStudentsToLocalStorage();
        renderClassroomGrid();
        renderStudentList();
      }
    } else {
      // Seat is empty -> Open a modern dropdown list of unassigned students to assign as locked seat
      showStudentAssignDropdown(index, cellElement);
    }
  }

  // Create inline modal/dropdown for student manual selection
  function showStudentAssignDropdown(seatIndex, cellElement) {
    // Remove any existing dropdowns
    const oldDropdown = document.querySelector('.seat-assign-dropdown');
    if (oldDropdown) oldDropdown.remove();

    // Find active students that are not currently assigned to any seat
    const assignedIds = Object.values(state.seats);
    const unassigned = state.students.filter(s => !s.isAbsent && !assignedIds.includes(s.id));

    if (unassigned.length === 0) {
      alert("배치할 수 있는 대기 중인 학생이 없습니다! (모든 학생이 이미 배치되었거나 제외됨)");
      return;
    }

    // Create dropdown element
    const dropdown = document.createElement('div');
    dropdown.className = 'seat-assign-dropdown glassmorphism';
    
    // Absolute position underneath the clicked cell
    const rect = cellElement.getBoundingClientRect();
    dropdown.style.position = 'fixed';
    dropdown.style.top = `${rect.bottom + window.scrollY + 6}px`;
    dropdown.style.left = `${rect.left + window.scrollX}px`;
    dropdown.style.width = `${rect.width}px`;
    dropdown.style.maxHeight = '200px';
    dropdown.style.overflowY = 'auto';
    dropdown.style.zIndex = '999';
    dropdown.style.borderRadius = '8px';
    dropdown.style.border = '1px solid var(--accent-primary)';
    dropdown.style.background = 'var(--bg-tertiary)';
    dropdown.style.padding = '4px';

    dropdown.innerHTML = `
      <div style="font-size:0.75rem;padding:6px;color:var(--text-secondary);font-weight:700;border-bottom:1px solid var(--border-color)">
        고정 배치 학생 선택:
      </div>
    `;

    unassigned.forEach(student => {
      const option = document.createElement('div');
      option.className = 'dropdown-option-item';
      option.style.padding = '8px 6px';
      option.style.fontSize = '0.85rem';
      option.style.cursor = 'pointer';
      option.style.borderRadius = '4px';
      option.style.color = 'var(--text-primary)';
      option.textContent = student.name;

      option.addEventListener('hover', () => {
        option.style.backgroundColor = 'var(--accent-glow)';
      });

      option.addEventListener('click', (e) => {
        e.stopPropagation();
        
        // Assign student to this seat & Lock
        state.seats[seatIndex] = student.id;
        student.isLocked = true;
        student.seatId = seatIndex;
        
        saveSeatsToLocalStorage();
        saveStudentsToLocalStorage();
        dropdown.remove();
        renderClassroomGrid();
        renderStudentList();
      });

      dropdown.appendChild(option);
    });

    // Append to body and add body click listener to close dropdown
    document.body.appendChild(dropdown);
    
    // Close dropdown on clicking outside
    const closeDropdownHandler = (e) => {
      if (!dropdown.contains(e.target) && e.target !== cellElement) {
        dropdown.remove();
        document.removeEventListener('click', closeDropdownHandler);
      }
    };
    
    setTimeout(() => {
      document.addEventListener('click', closeDropdownHandler);
    }, 10);
  }

  // Add styles for dropdown option hovering since standard CSS isn't applied to dynamically created style elements easily
  const style = document.createElement('style');
  style.innerHTML = `
    .dropdown-option-item:hover {
      background-color: var(--accent-primary) !important;
      color: white !important;
    }
  `;
  document.head.appendChild(style);

  // --- 6. Fisher-Yates Shuffling Core Engine ---
  function performShuffle() {
    const cols = state.layout.cols;
    const rows = state.layout.rows;
    const totalCells = rows * cols;

    // 1. Gather all active (present) students
    const activeStudents = state.students.filter(s => !s.isAbsent);
    if (activeStudents.length === 0) {
      alert("배치할 학생이 없습니다. 학생 명렬을 등록하고 참석으로 토글해 주세요!");
      return false;
    }

    // 2. Identify locked students and their seats
    const lockedStudents = activeStudents.filter(s => s.isLocked && s.seatId !== null && s.seatId < totalCells);
    const lockedSeatsMap = {};
    lockedStudents.forEach(s => {
      lockedSeatsMap[s.seatId] = s.id;
    });

    // 3. Identify all available placement seats (exclude aisles and locked seats)
    const availableSeatIndices = [];
    for (let i = 0; i < totalCells; i++) {
      // Cannot place in aisle or in a locked seat
      if (!state.layout.aisles.includes(i) && !lockedSeatsMap[i]) {
        availableSeatIndices.push(i);
      }
    }

    // 4. Gather students to shuffle (active students who are not locked)
    const studentsToShuffle = activeStudents.filter(s => !s.isLocked);

    // 5. Check capacity
    if (studentsToShuffle.length > availableSeatIndices.length) {
      alert(`배치 실패: 사용 가능한 자리(${availableSeatIndices.length}개)보다 배치할 학생(${studentsToShuffle.length}명)이 더 많습니다. 행/열 개수를 늘리거나 통로 설정을 줄여주세요!`);
      return false;
    }

    // 6. Perform Fisher-Yates Shuffle on students
    const shuffledStudents = [...studentsToShuffle];
    for (let i = shuffledStudents.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffledStudents[i], shuffledStudents[j]] = [shuffledStudents[j], shuffledStudents[i]];
    }

    // 7. Perform Fisher-Yates Shuffle on available seats to ensure fair distribution of positions
    const shuffledSeats = [...availableSeatIndices];
    for (let i = shuffledSeats.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffledSeats[i], shuffledSeats[j]] = [shuffledSeats[j], shuffledSeats[i]];
    }

    // 8. Create temporary assignment maps
    const newSeats = { ...lockedSeatsMap }; // Preserve locked seats
    
    // Assign shuffled students to shuffled seats
    shuffledStudents.forEach((student, index) => {
      const seatIndex = shuffledSeats[index];
      newSeats[seatIndex] = student.id;
    });

    // 9. Save mappings for execution
    state.unassignedStudents = shuffledStudents;
    state.emptySeatIndices = shuffledSeats;
    state.rouletteAssignMap = newSeats;

    return true;
  }

  // --- 7. Execution of Drawing Modes ---
  
  // A. INSTANT MODE
  function executeInstantShuffle() {
    if (!performShuffle()) return;

    // Apply the layout directly
    state.seats = state.rouletteAssignMap;
    saveSeatsToLocalStorage();
    renderClassroomGrid();
    
    // Fire confetti celebrating complete seat picker assignment!
    confetti({
      particleCount: 150,
      spread: 70,
      origin: { y: 0.6 }
    });
  }

  // B. ROULETTE MODE
  function initRouletteMode() {
    if (!performShuffle()) return;

    if (state.unassignedStudents.length === 0) {
      alert("룰렛으로 배치할 미배치 학생이 없습니다. (모든 학생이 고정석임)");
      return;
    }

    // Reset roulette drawing counter
    state.currentRouletteIndex = 0;
    
    // Clear all empty slots in the current seats map (to show drawing live)
    const lockedIds = state.students.filter(s => s.isLocked).map(s => s.id);
    for (let key in state.seats) {
      if (!lockedIds.includes(state.seats[key])) {
        delete state.seats[key];
      }
    }
    renderClassroomGrid();

    // Show the modal
    el.rouletteOverlay.classList.remove('hidden');
    setupRouletteStep();
  }

  function setupRouletteStep() {
    const totalSteps = state.unassignedStudents.length;
    if (state.currentRouletteIndex >= totalSteps) {
      // Drawing completed!
      el.rouletteOverlay.classList.add('hidden');
      confetti({
        particleCount: 180,
        spread: 80,
        origin: { y: 0.6 }
      });
      return;
    }

    const currentSeatIndex = state.emptySeatIndices[state.currentRouletteIndex];
    const cols = state.layout.cols;
    const row = Math.floor(currentSeatIndex / cols) + 1;
    const col = (currentSeatIndex % cols) + 1;
    
    el.rouletteCurrentSeat.textContent = `${col}분단 ${row}열`;

    // Populate track with name elements
    el.spinnerTrack.style.transition = 'none';
    el.spinnerTrack.style.transform = 'translateX(0px)';
    el.spinnerTrack.innerHTML = '';

    // Create a pool of student names for visualization
    const targetStudent = state.unassignedStudents[state.currentRouletteIndex];
    const pool = [];
    
    // Gather all active students name
    const allNames = state.students.filter(s => !s.isAbsent).map(s => s.name);
    
    // Fill wheel elements (about 40 items)
    for (let i = 0; i < 35; i++) {
      const idx = Math.floor(Math.random() * allNames.length);
      pool.push(allNames[idx]);
    }
    
    // Inject the target student at exactly the 30th slot
    pool[30] = targetStudent.name;

    // Render HTML items
    pool.forEach((name) => {
      const item = document.createElement('div');
      item.className = 'spinner-item';
      item.textContent = name;
      el.spinnerTrack.appendChild(item);
    });

    el.btnStartRouletteSpin.disabled = false;
  }

  function spinRoulette() {
    el.btnStartRouletteSpin.disabled = true;
    
    const itemWidth = 120; // Matches CSS .spinner-item width
    const targetOffset = 30 * itemWidth; 
    
    // Add minor randomized offset so spinner line lands in the middle of target
    const randomFudge = 35 + Math.floor(Math.random() * 50);
    const totalSlide = -(targetOffset - 240 + randomFudge); // 240 is half viewport of 480px width
    
    el.spinnerTrack.style.transition = 'transform 3.5s cubic-bezier(0.1, 0.8, 0.2, 1)';
    el.spinnerTrack.style.transform = `translateX(${totalSlide}px)`;

    // Wait for animation to finish
    setTimeout(() => {
      const targetStudent = state.unassignedStudents[state.currentRouletteIndex];
      const targetSeatIdx = state.emptySeatIndices[state.currentRouletteIndex];
      
      // Update seat map state
      state.seats[targetSeatIdx] = targetStudent.id;
      saveSeatsToLocalStorage();
      renderClassroomGrid();

      // Mini confetti on the newly filled cell
      confetti({
        particleCount: 20,
        spread: 30,
        origin: { y: 0.8 }
      });

      // Proceed to next step
      state.currentRouletteIndex++;
      
      setTimeout(() => {
        setupRouletteStep();
      }, 1000);

    }, 3600);
  }

  // C. CARD FLIP MODE
  function executeCardShuffle() {
    if (!performShuffle()) return;

    // Clear previous flip memory
    const totalCells = state.layout.rows * state.layout.cols;
    for (let i = 0; i < totalCells; i++) {
      localStorage.removeItem(`flipped_seat_${i}`);
    }

    state.seats = state.rouletteAssignMap;
    saveSeatsToLocalStorage();
    renderClassroomGrid();
    
    alert("모든 자리가 카드 뒤집기(물음표) 형태로 배치되었습니다! 배치판의 자리를 클릭하여 카드를 뒤집어 보세요.");
  }

  // D. LUCKY DRAW (BOX) MODE
  function initBoxMode() {
    if (!performShuffle()) return;

    if (state.unassignedStudents.length === 0) {
      alert("배치할 미배치 학생이 없습니다. (모든 학생이 고정석임)");
      return;
    }

    // Set final seats mapping but keep them visual hidden on primary grid
    state.seats = state.rouletteAssignMap;
    saveSeatsToLocalStorage();
    renderClassroomGrid(); // This will render empty since they are in box mode

    // Open overlay
    el.boxOverlay.classList.remove('hidden');
    renderBoxGrid();
  }

  function renderBoxGrid() {
    el.boxGrid.innerHTML = '';
    
    // We create a box for each unassigned student
    // We map each box to a randomized index mapping
    const boxesData = state.unassignedStudents.map((student, idx) => {
      const seatIndex = state.emptySeatIndices[idx];
      const cols = state.layout.cols;
      const row = Math.floor(seatIndex / cols) + 1;
      const col = (seatIndex % cols) + 1;
      return {
        student: student,
        seatIndex: seatIndex,
        seatLabel: `${col}분단 ${row}열`
      };
    });

    // Shuffle the boxes list so students don't know which box corresponds to which index
    const shuffledBoxes = [...boxesData];
    for (let i = shuffledBoxes.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffledBoxes[i], shuffledBoxes[j]] = [shuffledBoxes[j], shuffledBoxes[i]];
    }

    // Render Box elements
    shuffledBoxes.forEach((data, index) => {
      const box = document.createElement('div');
      box.className = 'box-item';
      box.dataset.opened = 'false';

      box.innerHTML = `
        <span class="box-icon">🎁</span>
        <span class="box-seat-number">${index + 1}번 상자</span>
        <div class="box-item-reveal">
          <span class="box-student-name">${data.student.name}</span>
          <span class="box-seat-label">${data.seatLabel}</span>
        </div>
      `;

      box.addEventListener('click', () => {
        openSingleBox(box);
      });

      el.boxGrid.appendChild(box);
    });
  }

  function openSingleBox(boxElement) {
    if (boxElement.dataset.opened === 'true') return;
    
    boxElement.dataset.opened = 'true';
    boxElement.classList.add('opened');
    boxElement.style.animation = 'none';

    // Play box opening confetti burst
    confetti({
      particleCount: 15,
      spread: 45,
      origin: { y: 0.8 }
    });

    // Force updates on classroom main background grid
    renderClassroomGrid();
  }

  function autoOpenAllBoxes() {
    const boxes = el.boxGrid.querySelectorAll('.box-item');
    let delay = 0;
    boxes.forEach(box => {
      if (box.dataset.opened === 'false') {
        setTimeout(() => {
          openSingleBox(box);
        }, delay);
        delay += 150; // Staggered opening
      }
    });
  }

  // --- 8. File Operations (CSV Import / Export) ---
  
  // CSV Import
  el.btnImportCsv.addEventListener('click', () => {
    el.csvFileInput.click();
  });

  el.csvFileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(evt) {
      const text = evt.target.result;
      
      // Parse names (comma, tab, or newline separated)
      let parsedNames = [];
      if (text.includes(',')) {
        parsedNames = text.split(',').map(name => name.trim());
      } else {
        parsedNames = text.split(/\r?\n/).map(name => name.trim());
      }

      // Filter empty values
      parsedNames = parsedNames.filter(name => name.length > 0);

      if (parsedNames.length > 0) {
        state.students = parsedNames.map((name, i) => ({
          id: 'std_' + Date.now() + '_' + i,
          name: name,
          isAbsent: false,
          isLocked: false,
          seatId: null
        }));
        
        saveStudentsToLocalStorage();
        updateTextareaFromState();
        renderStudentList();
        
        // Reset all assignments on list import
        state.seats = {};
        saveSeatsToLocalStorage();
        renderClassroomGrid();
        
        alert(`${parsedNames.length}명의 학생을 성공적으로 등록했습니다.`);
      } else {
        alert("가져올 수 있는 이름이 파일에 존재하지 않습니다.");
      }
    };
    reader.readAsText(file);
    // Reset file input value to allow re-importing same file
    el.csvFileInput.value = '';
  });

  // CSV Export
  el.btnExportCsv.addEventListener('click', () => {
    if (state.students.length === 0) {
      alert("내보낼 학생 목록이 없습니다.");
      return;
    }

    const csvContent = state.students.map(s => s.name).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', '학급학생명렬.csv');
    link.style.visibility = 'hidden';
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  });

  // --- 9. Event Listeners ---

  // Sidebar Save Textarea
  el.btnSaveStudents.addEventListener('click', () => {
    const text = el.studentTextarea.value;
    const names = text.split(/\r?\n/).map(n => n.trim()).filter(n => n.length > 0);

    if (names.length === 0) {
      alert("한 명 이상의 이름을 입력해 주세요.");
      return;
    }

    // Preserve existing status (like lock/absence) if names match
    const newStudents = names.map((name, i) => {
      const existing = state.students.find(s => s.name === name);
      if (existing) {
        return existing;
      }
      return {
        id: 'std_' + Date.now() + '_' + i,
        name: name,
        isAbsent: false,
        isLocked: false,
        seatId: null
      };
    });

    state.students = newStudents;
    saveStudentsToLocalStorage();
    renderStudentList();
    
    // Clear seat allocations for removed students
    const validIds = newStudents.map(s => s.id);
    for (let key in state.seats) {
      if (!validIds.includes(state.seats[key])) {
        delete state.seats[key];
      }
    }
    saveSeatsToLocalStorage();
    renderClassroomGrid();
    
    alert(`${newStudents.length}명의 학생 명렬을 갱신하였습니다.`);
  });

  // Sidebar Clear Button
  el.btnClearStudents.addEventListener('click', () => {
    if (confirm("정말로 학생 목록을 전부 비우시겠습니까?")) {
      state.students = [];
      state.seats = {};
      saveStudentsToLocalStorage();
      saveSeatsToLocalStorage();
      updateTextareaFromState();
      renderStudentList();
      renderClassroomGrid();
    }
  });

  // Toggle All Exclusions Link
  let toggleStateAllActive = true;
  el.btnToggleAllExclusions.addEventListener('click', () => {
    toggleStateAllActive = !toggleStateAllActive;
    state.students.forEach(s => {
      s.isAbsent = !toggleStateAllActive;
      if (s.isAbsent) {
        s.isLocked = false;
        s.seatId = null;
      }
    });
    el.btnToggleAllExclusions.textContent = toggleStateAllActive ? "모두 선택" : "모두 해제";
    saveStudentsToLocalStorage();
    saveSeatsToLocalStorage();
    renderStudentList();
    renderClassroomGrid();
  });

  // Layout Grid size inputs increase/decrease
  document.querySelectorAll('.num-btn').forEach(button => {
    button.addEventListener('click', (e) => {
      const targetId = button.dataset.target;
      const input = document.getElementById(targetId);
      let val = parseInt(input.value);
      
      if (button.classList.contains('increase')) {
        val = Math.min(parseInt(input.max), val + 1);
      } else {
        val = Math.max(parseInt(input.min), val - 1);
      }
      
      input.value = val;
      // Trigger grid redraw
      renderClassroomGrid();
    });
  });

  // Grid inputs manual change
  el.inputCols.addEventListener('change', () => {
    let val = parseInt(el.inputCols.value);
    val = Math.max(1, Math.min(12, val));
    el.inputCols.value = val;
    renderClassroomGrid();
  });

  el.inputRows.addEventListener('change', () => {
    let val = parseInt(el.inputRows.value);
    val = Math.max(1, Math.min(12, val));
    el.inputRows.value = val;
    renderClassroomGrid();
  });

  // Layout Edit Mode Radio Toggle
  el.layoutEditModeRadio.forEach(radio => {
    radio.addEventListener('change', (e) => {
      state.editMode = e.target.value;
    });
  });

  // Mode Selection Tabs
  el.modeTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      el.modeTabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      state.activeMode = tab.dataset.mode;
      renderClassroomGrid();
    });
  });

  // Mobile Sidebar Toggle
  el.sidebarToggle.addEventListener('click', () => {
    el.sidebar.classList.toggle('collapsed');
  });

  // Theme Toggle
  el.themeToggle.addEventListener('click', () => {
    const newTheme = state.theme === 'dark' ? 'light' : 'dark';
    state.theme = newTheme;
    document.documentElement.setAttribute('data-theme', newTheme);
    localStorage.setItem('seat_picker_theme', newTheme);
  });

  // Shuffle Trigger Button (Based on selected mode)
  el.btnShuffle.addEventListener('click', () => {
    if (state.activeMode === 'instant') {
      executeInstantShuffle();
    } else if (state.activeMode === 'roulette') {
      initRouletteMode();
    } else if (state.activeMode === 'card') {
      executeCardShuffle();
    } else if (state.activeMode === 'box') {
      initBoxMode();
    }
  });

  // Reset Seats Allocations
  el.btnResetSeats.addEventListener('click', () => {
    if (confirm("배치된 자리를 모두 초기화하겠습니까? (고정석 정보는 유지됩니다)")) {
      const lockedIds = state.students.filter(s => s.isLocked).map(s => s.id);
      for (let key in state.seats) {
        if (!lockedIds.includes(state.seats[key])) {
          delete state.seats[key];
        }
      }
      saveSeatsToLocalStorage();
      renderClassroomGrid();
    }
  });

  // Image Export using HTML2Canvas
  el.btnExportImage.addEventListener('click', () => {
    const target = document.querySelector('.board-container');
    
    // Temporarily hide action-bar during photo capture
    const actionBar = document.querySelector('.action-bar');
    actionBar.style.opacity = '0';

    html2canvas(target, {
      backgroundColor: state.theme === 'dark' ? '#0a0e1a' : '#f4f6f9',
      scale: 2 // Higher resolution capture
    }).then(canvas => {
      // Restore action bar visibility
      actionBar.style.opacity = '1';

      const image = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = '학급자리배치도.png';
      link.href = image;
      link.click();
    }).catch(err => {
      actionBar.style.opacity = '1';
      alert("이미지 저장 중 오류가 발생했습니다: " + err);
    });
  });

  // Print Screen Trigger
  el.btnPrint.addEventListener('click', () => {
    window.print();
  });

  // Overlays Event triggers
  el.btnStartRouletteSpin.addEventListener('click', spinRoulette);
  el.btnCloseRoulette.addEventListener('click', () => {
    el.rouletteOverlay.classList.add('hidden');
    // Ensure final state gets fully rendered on closure
    renderClassroomGrid();
  });

  el.btnAutoOpenBoxes.addEventListener('click', autoOpenAllBoxes);
  el.btnCloseBox.addEventListener('click', () => {
    el.boxOverlay.classList.add('hidden');
    renderClassroomGrid();
  });

  // --- 10. Start App ---
  loadFromLocalStorage();
  renderStudentList();
  renderClassroomGrid();
  
  // Collapse sidebar by default on smaller screens
  if (window.innerWidth <= 992) {
    el.sidebar.classList.add('collapsed');
  }

});
