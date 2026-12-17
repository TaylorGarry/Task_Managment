import puppeteer from "puppeteer";
import fs from "fs/promises";
import path from "path";

const TEMPLATE_PATH = path.resolve("templates/offerLetter.html");

const render = (tpl, vars) =>
  tpl.replace(/{{\s*(\w+)\s*}}/g, (_, k) => vars[k] ?? "");

const inr = (n) =>
  n == null || n === "" ? "________" : `Rs. ${Number(n).toLocaleString("en-IN")}/-`;

export const generateOfferLetterPDF = async (customData) => {
  const template = await fs.readFile(TEMPLATE_PATH, "utf-8");

  const html = render(template, {
    realName: customData.name || "Candidate Name",
    username: customData.email ? customData.email.split("@")[0] : "",
    designation: customData.designation || "Employee",
    department: "Operations", 
    ctc: inr(customData.ctc),
    dateOfJoining: customData.joiningDate
      ? new Date(customData.joiningDate).toLocaleDateString("en-GB", {
          day: "2-digit", month: "long", year: "numeric",
        })
      : "________",
      
    letterDate: new Date().toLocaleDateString("en-GB", {
      day: "2-digit", month: "long", year: "numeric",
    }),
    
    officeLocation: "Gurugram",
    empId: "",
    offerRef: `FDBS/HR/${new Date().getFullYear()}/${Math.floor(100000 + Math.random() * 900000)}`,
  });

  const outDir = path.join(process.cwd(), "storage", "offerLetters");
  await fs.mkdir(outDir, { recursive: true });
  const outPath = path.join(outDir, `offer-${Date.now()}.pdf`);

  const browser = await puppeteer.launch({
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "networkidle0" });
    await page.pdf({
      path: outPath,
      format: "A4",
      printBackground: true,
      margin: { top: "15mm", bottom: "15mm", left: "15mm", right: "15mm" },
    });
  } finally {
    await browser.close();
  }

  return outPath;
};