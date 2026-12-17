export const getISTime = () => {
  const ist = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
  return ist;
};

export const getShiftDate = () => {
  const istNow = getISTime();
  const shiftDate = new Date(istNow);
  
  if (istNow.getHours() < 12) {
    shiftDate.setDate(shiftDate.getDate() - 1);
  }
  
  shiftDate.setHours(0, 0, 0, 0);
  return shiftDate;  
};

export const calculateShiftWindows = (employee, taskDate, shift) => {
  try {

    if (!employee || !taskDate || !shift) {
      console.error("❌ Missing parameters for shift calculation");
      return null;
    }

    const istTime = getISTime();
    const date = new Date(taskDate);

    const getEffectiveDate = () => {
  const effectiveDate = new Date(date);
  effectiveDate.setHours(0, 0, 0, 0);  // Just set to midnight, no day subtraction
  return effectiveDate;
};

    const effectiveDate = getEffectiveDate();
    
    let baseDate = new Date(effectiveDate);
    if (employee.shiftStartHour === 1 && employee.shiftEndHour === 10) {
      const currentDate = new Date(istTime);
      currentDate.setHours(0, 0, 0, 0);
      
      const taskDateOnly = new Date(effectiveDate);
      taskDateOnly.setHours(0, 0, 0, 0);
      
      const yesterday = new Date(currentDate);
      yesterday.setDate(yesterday.getDate() - 1);
      
      if (taskDateOnly.getTime() === yesterday.getTime()) {
        baseDate = new Date(currentDate);
      }
    }
    
    const startShiftStart = new Date(baseDate);
    startShiftStart.setHours(employee.shiftStartHour, 0, 0, 0);
    
    const windows = {
      Start: {
        start: new Date(startShiftStart),
        end: new Date(startShiftStart.getTime() + 2 * 60 * 60 * 1000)
      },
      Mid: {
        start: new Date(startShiftStart.getTime() + 3 * 60 * 60 * 1000),
        end: new Date(startShiftStart.getTime() + 6 * 60 * 60 * 1000)
      },
      End: {
        start: new Date(startShiftStart.getTime() + 8.5 * 60 * 60 * 1000),
        end: new Date(startShiftStart.getTime() + 10 * 60 * 60 * 1000)
      }
    };
    const adjustOvernight = (window) => {
      if (window.end.getDate() !== baseDate.getDate()) {
        const nextDay = new Date(baseDate);
        nextDay.setDate(nextDay.getDate() + 1);
        if (window.start.getDate() === baseDate.getDate()) {
          window.end = nextDay;
          window.end.setHours(window.end.getHours(), 0, 0, 0);
        } else {
          window.start = nextDay;
          window.start.setHours(window.start.getHours(), 0, 0, 0);
          window.end = new Date(nextDay.getTime() + (window.end.getTime() - window.start.getTime()));
        }
      }
    };

    if (employee.shiftEndHour < employee.shiftStartHour) {
      adjustOvernight(windows.Start);
      adjustOvernight(windows.Mid);
      adjustOvernight(windows.End);
    }
    return windows;

  } catch (error) {
    console.error("❌ Error in calculateShiftWindows:", error);
    return null;
  }
};

export const getShiftWindow = (employee, taskDate, shift) => {
  const windows = calculateShiftWindows(employee, taskDate, shift);
  if (!windows) {
    return null;
  }
  const window = windows[shift];
  if (!window) {
    return null;
  }
  return window;
};