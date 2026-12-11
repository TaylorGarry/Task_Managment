export const generateEmployeeIdCardSides = async (employee = {}) => {
  const employeeName = employee.realName || employee.username || 'Employee';
  const designation = employee.designation || '';
  const department = employee.department || '';
  const empId = employee.empId || '';
  const bloodGroup = employee.bloodGroup || 'N/A';
  const contactNumber = employee.contactNumber || 'N/A';
  const emergencyContact = employee.emergencyContactNumber || 'N/A';
  const photoUrl = employee.profilePhotoUrl || '';
const createCardCanvas = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 768;
      canvas.height = 1280;
      const ctx = canvas.getContext("2d");
      return { canvas, ctx };
    };

    const frontCard = createCardCanvas();
    const backCard = createCardCanvas();
    if (!frontCard.ctx || !backCard.ctx) {
      throw new Error("Unable to generate ID card");
    }
    const frontCtx = frontCard.ctx;
    const backCtx = backCard.ctx;

    const drawTemplate = (ctx) => {
      const w = 768;
      const h = 1280;

      // Constants for waves
      const topBlueHeight = 150;
      const topWaveY = 120;
      const topWaveAmp = 15;
      const yellowThickness = 12;

      const bottomBlueHeight = 110;
      const bottomWaveY = h - 110;
      const bottomWaveAmp = 15;

      // 1. White Background
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, h);

      // 2. Top Blue Wave Shape
      ctx.fillStyle = "#1f4e79";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, topWaveY);

      const steps = 100;
      for (let i = steps; i >= 0; i--) {
        const x = (i / steps) * w;
        const y = topWaveY + topWaveAmp * Math.sin((x / w) * Math.PI * 2 + Math.PI * 0.8);
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();

      // 3. Top Yellow Wave Shape
      ctx.fillStyle = "#f2cf00";
      ctx.beginPath();

      for (let i = 0; i <= steps; i++) {
        const x = (i / steps) * w;
        const y = topWaveY + topWaveAmp * Math.sin((x / w) * Math.PI * 2 + Math.PI * 0.8);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }

      for (let i = steps; i >= 0; i--) {
        const x = (i / steps) * w;
        const y = topWaveY + topWaveAmp * Math.sin((x / w) * Math.PI * 2 + Math.PI * 0.8) + yellowThickness;
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();

      // 4. Bottom Blue Wave Shape
      ctx.fillStyle = "#1f4e79";
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(w, h);
      ctx.lineTo(w, bottomWaveY);

      for (let i = steps; i >= 0; i--) {
        const x = (i / steps) * w;
        const y = bottomWaveY + bottomWaveAmp * Math.sin((x / w) * Math.PI * 2 + Math.PI * 0.8);
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();

      // 5. Bottom Yellow Wave Shape
      ctx.fillStyle = "#f2cf00";
      ctx.beginPath();

      for (let i = 0; i <= steps; i++) {
        const x = (i / steps) * w;
        const y = bottomWaveY + bottomWaveAmp * Math.sin((x / w) * Math.PI * 2 + Math.PI * 0.8) - yellowThickness;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }

      for (let i = steps; i >= 0; i--) {
        const x = (i / steps) * w;
        const y = bottomWaveY + bottomWaveAmp * Math.sin((x / w) * Math.PI * 2 + Math.PI * 0.8);
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
    };

    drawTemplate(frontCtx);
    drawTemplate(backCtx);

    // --- FRONT SIDE ---

    // 1. Moved Logo Up (Y was 268, now 210)
    frontCtx.textAlign = "center";
    frontCtx.fillStyle = "#f2cf00";
    frontCtx.fillRect(96, 210, 86, 64);
    frontCtx.fillStyle = "#ffffff";
    frontCtx.font = "700 54px Arial";
    frontCtx.fillText("FD", 139, 259);
    frontCtx.fillStyle = "#0f3f69";
    frontCtx.font = "700 66px Arial";
    frontCtx.fillText("BUSINESS", 360, 260);
    frontCtx.fillStyle = "#f2cf00";
    frontCtx.font = "700 30px Arial";
    frontCtx.fillText("Service Private Limited", 384, 308);

    const photoX = 224;
    const photoY = 410;
    const photoSize = 308;
    frontCtx.strokeStyle = "#1f4e79";
    frontCtx.lineWidth = 5;
    frontCtx.beginPath();
    frontCtx.arc(photoX + photoSize / 2, photoY + photoSize / 2, photoSize / 2 + 3, 0, Math.PI * 2);
    frontCtx.stroke();

    if (photoUrl) {
      try {
        const photo = await new Promise((resolve, reject) => {
          const img = new window.Image();
          img.crossOrigin = "anonymous";
          img.onload = () => resolve(img);
          img.onerror = reject;
          img.src = photoUrl;
        });
        const srcSize = Math.min(photo.width, photo.height);
        const sx = (photo.width - srcSize) / 2;
        const sy = (photo.height - srcSize) / 2;
        frontCtx.save();
        frontCtx.beginPath();
        frontCtx.arc(photoX + photoSize / 2, photoY + photoSize / 2, photoSize / 2, 0, Math.PI * 2);
        frontCtx.clip();
        frontCtx.drawImage(photo, sx, sy, srcSize, srcSize, photoX, photoY, photoSize, photoSize);
        frontCtx.restore();
      } catch {
      }
    }

    frontCtx.fillStyle = "#1f4e79";
    frontCtx.textAlign = "center";
    frontCtx.font = "500 54px Arial";
    frontCtx.fillText(employeeName, 384, 790);
    frontCtx.font = "500 46px Arial";
    frontCtx.fillText(designation || "Employee", 384, 855);
    frontCtx.font = "500 36px Arial";
    frontCtx.fillText(department, 384, 908);
    frontCtx.font = "500 38px Arial";
    frontCtx.textAlign = "left";
    frontCtx.fillText("Emp ID", 170, 1000);
    frontCtx.fillText("Blood Group", 170, 1060);
    frontCtx.textAlign = "center";
    frontCtx.fillText(":", 415, 1000);
    frontCtx.fillText(":", 415, 1060);
    frontCtx.textAlign = "left";
    frontCtx.fillText(empId || "N/A", 442, 1000);
    frontCtx.fillText(bloodGroup, 442, 1060);

    // --- BACK SIDE ---

    backCtx.fillStyle = "#1f4e79";
    backCtx.textAlign = "left";
    backCtx.font = "500 32px Arial";
    backCtx.fillText(`Contact: ${contactNumber}`, 126, 286);
    backCtx.fillText(`Emg Contact: ${emergencyContact}`, 126, 342);

    backCtx.textAlign = "left";
    backCtx.font = "500 30px Arial";

    // 2. Added "INSTRUCTIONS" in bold
    backCtx.font = "bold 32px Arial";
    backCtx.fillText("INSTRUCTIONS", 146, 500);

    // Instructions shifted down slightly to accommodate the title
    backCtx.font = "500 30px Arial";
    backCtx.fillText("1.This ID Card is NonTransferable", 146, 560);
    backCtx.fillText("2.It is mandatory to display the ID", 146, 602);
    backCtx.fillText("card while on duty.", 146, 640);
    backCtx.fillText("3.Loss of this ID Card should be", 146, 684);
    backCtx.fillText("reported to the issuing authority", 146, 724);
    backCtx.fillText("4.Duplicate ID Card would be", 146, 768);
    backCtx.fillText("issued at a cost of Rs.200/-", 146, 808);

    backCtx.textAlign = "left";
    // 3. Made Company Name bold at the back side
    backCtx.font = "bold 28px Arial";
    backCtx.fillText("FD Business Service Private Limited", 126, 936);

    backCtx.font = "500 24px Arial";
    backCtx.fillText("Unit no 118,119,120,", 126, 980);
    backCtx.fillText("Suncity Success Tower", 126, 1016);
    backCtx.fillText("Golf Course Extn. Road", 126, 1052);
    backCtx.fillText("Sector -65, Gurugram 122018", 126, 1088);
  return { frontCanvas: frontCard.canvas, backCanvas: backCard.canvas };

};
