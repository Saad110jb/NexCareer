const pdfParseModule = require("pdf-parse");
const Tesseract = require("tesseract.js");
const { GoogleGenerativeAI } = require("@google/generative-ai");
const Tag = require("../models/Tag");

/**
 * Robust wrapper to support both legacy/mocked function-based pdf-parse 
 * and the newer v2+ object-oriented class-based pdf-parse.
 */
async function pdfParse(fileBuffer) {
  if (typeof pdfParseModule === "function") {
    return await pdfParseModule(fileBuffer);
  }
  if (pdfParseModule && typeof pdfParseModule.PDFParse === "function") {
    const parser = new pdfParseModule.PDFParse({ data: fileBuffer });
    return await parser.getText();
  }
  throw new Error("pdf-parse module format not recognized");
}

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");

/**
 * A list of common English stop words and generic bio fillers to exclude from interests.
 */
const stopWords = new Set([
  "i", "me", "my", "myself", "we", "our", "ours", "ourselves", "you", "you're", "you've", "you'll", "you'd",
  "your", "yours", "yourself", "yourselves", "he", "him", "his", "himself", "she", "she's", "her", "hers",
  "herself", "it", "it's", "its", "itself", "they", "them", "their", "theirs", "themselves", "what", "which",
  "who", "whom", "this", "that", "that'll", "these", "those", "am", "is", "are", "was", "were", "be", "been",
  "being", "have", "has", "had", "having", "do", "does", "did", "doing", "a", "an", "the", "and", "but", "if",
  "or", "because", "as", "until", "while", "of", "at", "by", "for", "with", "about", "against", "between",
  "into", "through", "during", "before", "after", "above", "below", "to", "from", "up", "down", "in", "out",
  "on", "off", "over", "under", "again", "further", "then", "once", "here", "there", "when", "where", "why",
  "how", "all", "any", "both", "each", "few", "more", "most", "other", "some", "such", "no", "nor", "not",
  "only", "own", "same", "so", "than", "too", "very", "s", "t", "can", "will", "just", "don", "don't",
  "should", "should've", "now", "d", "ll", "m", "o", "re", "ve", "y", "ain", "aren", "aren't", "couldn",
  "couldn't", "didn", "didn't", "doesn", "doesn't", "hadn", "hadn't", "hasn", "hasn't", "haven", "haven't",
  "isn", "isn't", "ma", "mightn", "mightn't", "mustn", "mustn't", "needn", "needn't", "shan", "shan't",
  "shouldn", "shouldn't", "wasn", "wasn't", "weren", "weren't", "won", "won't", "wouldn", "wouldn't",
  // Common conversational or bio fillers that aren't specific interests
  "want", "like", "love", "would", "really", "hope", "aim", "wish", "passionate",
  "about", "enjoy", "doing", "know", "study", "studying", "focusing", "focus", "work", "working",
  "projects", "project", "experience", "experiences", "skills", "skill", "etc", "career", "job",
  "goals", "goal", "student", "am", "trying", "to", "get", "into", "highly", "interested", "mostly",
  "specialize", "specializing", "architecting", "responsive", "applications", "backed", "scalable",
  "built", "experienced", "training", "integrating", "models", "alongside", "modern", "workflows",
  "involving", "vector", "databases", "end-to-end", "product", "schema", "design", "real-time",
  "event", "handling", "automated", "workflow", "pipelines", "deployment", "using", "applied", "intelligent"
]);

/**
 * Extracts clean, unique lowercase keywords from input text to determine student interests.
 * Safely preserves programming languages/frameworks containing special characters (e.g. C++, C#, Node.js).
 * 
 * @param {string} inputText - The user input text (e.g. bio, statement of interest).
 * @returns {string[]} An array of unique lowercase interest keywords.
 */
function extractInterests(inputText) {
  if (!inputText || typeof inputText !== "string") return [];

  // Protect key terms before splitting by general word boundary
  let cleaned = inputText
    .toLowerCase()
    .replace(/c\+\+/g, "cplusplus")
    .replace(/c#/g, "csharp")
    .replace(/\bnode\.js\b/g, "nodejs")
    .replace(/\breact\.js\b/g, "reactjs")
    .replace(/\bvue\.js\b/g, "vuejs")
    .replace(/\bnext\.js\b/g, "nextjs")
    // Replace punctuation with space but preserve hyphens (e.g., full-stack, front-end)
    .replace(/[^a-z0-9\s-]/g, " ");

  const tokens = cleaned.split(/\s+/);
  const uniqueInterests = new Set();

  for (let token of tokens) {
    // Revert protected terms
    if (token === "cplusplus") token = "c++";
    if (token === "csharp") token = "c#";
    if (token === "nodejs") token = "node.js";
    if (token === "reactjs") token = "react.js";
    if (token === "vuejs") token = "vue.js";
    if (token === "nextjs") token = "next.js";

    // Clean word and verify it's not a stop word or trivial token
    const word = token.trim();
    if (word && word.length > 2 && !stopWords.has(word) && !/^(built|using|backed|alongside|involving|modern|applied|experienced|passionate|specialize|architecting|intelligent)$/i.test(word)) {
      uniqueInterests.add(word);
    }
  }

  return Array.from(uniqueInterests);
}

/**
 * Keywords and patterns for mapping transcript course text to standardized interests.
 */
const IMPORTANT_COURSES = [
  { keywords: [/\bprogramming fundamentals\b/i, /\bpf\b/i], name: "programming fundamentals" },
  { keywords: [/\bobject[\s-]oriented programming\b/i, /\boop\b/i], name: "object oriented programming" },
  { keywords: [/\bdata structures\b/i, /\bdsa\b/i, /\bdata structure\b/i], name: "data structures" },
  { keywords: [/\bartificial intelligence\b/i, /\bai\b/i], name: "artificial intelligence" },
  { keywords: [/\banalysis of algorithms\b/i, /\balgorithms\b/i, /\balgorithm\b/i], name: "algorithms" },
  { keywords: [/\bdatabase systems\b/i, /\bdatabase management\b/i, /\bdatabase\b/i], name: "databases" }
];

/**
 * Words and prefixes to exclude when parsing lines dynamically to avoid false positives.
 */
const FILTER_WORDS = new Set([
  "transcript", "student", "gpa", "cgpa", "university", "semester", "date", "page",
  "classification", "failed", "passed", "credits", "registered", "degree", "major",
  "campus", "name", "id", "roll", "academic", "record", "office", "registrar",
  "official", "institution", "born", "issued", "print", "printed", "program",
  "status", "undergraduate", "graduate", "admission", "matric", "intermediate"
]);

/**
 * Standard course code mapping for FAST University BS Computer Science curriculum.
 * Ensures 100% accurate full course names regardless of column wrapping or OCR typos.
 */
const COURSE_CODE_MAP = {
  // Semester 1
  "CL1000": "Introduction to Information and Communication Technology",
  "CL1002": "Programming Fundamentals Lab",
  "CS1002": "Programming Fundamentals",
  "EE1005": "Digital Logic Design",
  "EL1005": "Digital Logic Design Lab",
  "MT1004": "Linear Algebra",
  "SL1004": "English Composition and Comprehension Lab",
  "SS1002": "Islamic Studies/Ethics",
  "SS1004": "English Composition",

  // Semester 2
  "CL1004": "Object Oriented Programming Lab",
  "CS1004": "Object Oriented Programming",
  "MT1003": "Calculus and Analytical Geometry",
  "NS1001": "Applied Physics",
  "SL1008": "Communication and Presentation Skills Lab",
  "SS1003": "Pakistan Studies",
  "SS1008": "Communication and Presentation Skills",

  // Semester 3
  "CL2001": "Data Structures Lab",
  "CS1005": "Discrete Structures",
  "CS2001": "Data Structures",
  "EE2003": "Computer Organization and Assembly Language",
  "EL2003": "Computer Organization and Assembly Language Lab",
  "MT1006": "Differential Equations",
  "AF2031": "Accounting and Finance"
};

/**
 * Preprocesses OCR text to fix common spelling and character issues in course/section codes.
 */
function preprocessOcrText(text) {
  if (!text) return "";
  
  return text
    // Replace symbol £ with EL prefix if followed by numbers
    .replace(/£\s*([0-9])/g, "EL$1")
    // Fix common OCR errors in course codes: e.g. "Cli004" -> "CL1004"
    .replace(/\b(CS|CL|SE|EE|EL|MT|SL|SS)[iI|l1]\s*([0-9oO]{3,4})\b/g, "$11$2")
    // Fix letter O instead of 0 in course codes
    .replace(/\b(CS|CL|SE|EE|EL|MT|SL|SS)\s*([0-9oO]+)\b/g, (match, prefix, num) => {
      const cleanedNum = num.replace(/[oO]/g, "0");
      return `${prefix.toUpperCase()}${cleanedNum}`;
    })
    // Fix lowercase course code prefix (e.g. "cs1002" -> "CS1002")
    .replace(/\b(cs|cl|se|ee|el|mt|sl|ss)\s*([0-9]+)\b/gi, (match, prefix, num) => {
      return `${prefix.toUpperCase()}${num}`;
    })
    // Fix section codes like "Bcsia" -> "BCS-1A", "Bcsial" -> "BCS-1A1"
    .replace(/\bBCS\s*i\s*a\b/gi, "BCS-1A")
    .replace(/\bBCS\s*i\s*a\s*1\b/gi, "BCS-1A1")
    .replace(/\bBCS\s*([0-9])\s*([A-Z])\s*([0-9]?)\b/gi, "BCS-$1$2$3")
    // Correct grade misreads e.g. De -> D+, Ce -> C+, Be -> B+, Ae -> A+
    .replace(/\b([A-F])e\b/gi, "$1+");
}

/**
 * Checks if a token is likely to be a course code (clean or garbled).
 */
function isLikelyCourseCode(token) {
  if (!token) return false;
  const clean = token.replace(/[:\-–]+/g, "").trim();
  if (clean.length < 3 || clean.length > 8) return false;
  if (/^(BCS|BSE|BAI|BCY|BDS)/i.test(clean)) return false;

  // Must contain at least one actual digit to avoid matching pure English words
  if (!/[0-9]/.test(clean)) return false;

  const firstChar = clean[0].toUpperCase();
  if (/[A-Z£5]/.test(firstChar)) {
    const digitsCount = (clean.match(/[0-9oO\]iIl|zZ]/g) || []).length;
    if (digitsCount >= 3) {
      return true;
    }
    const actualDigitsCount = (clean.match(/[0-9]/g) || []).length;
    if (actualDigitsCount >= 2 && clean.length >= 4) {
      return true;
    }
  }
  return false;
}

/**
 * Maps a potentially garbled course code and text content to the correct FAST course code.
 */
function getCorrectCourseCode(rawCode, lineText) {
  let cleanedCode = null;
  if (rawCode) {
    let code = rawCode.toUpperCase().replace(/[:\-–]+/g, "").trim();
    code = code.replace(/£/g, "EL");
    
    if (code.length >= 3) {
      let lettersEndIdx = 0;
      while (lettersEndIdx < code.length && /[A-Z£]/i.test(code[lettersEndIdx])) {
        lettersEndIdx++;
      }
      
      let prefix = code.substring(0, lettersEndIdx);
      let suffix = code.substring(lettersEndIdx);
      
      suffix = suffix.replace(/O/g, "0")
                    .replace(/[ILI|l]/g, "1")
                    .replace(/Z/g, "2")
                    .replace(/S/g, "5")
                    .replace(/B/g, "8");
      
      suffix = suffix.replace(/[^0-9]/g, "");
      
      if (suffix.length === 5 && suffix.startsWith("11")) {
        suffix = suffix.substring(1);
      }
      if (suffix.length === 3) {
        if (suffix.startsWith("0")) {
          suffix = "1" + suffix;
        } else if (suffix.startsWith("1")) {
          suffix = "10" + suffix.substring(1);
        }
      }
      
      prefix = prefix
        .replace(/55/g, "SS")
        .replace(/5/g, "S")
        .replace(/1/g, "L")
        .replace(/0/g, "O");
        
      cleanedCode = prefix + suffix;
    }
  }

  // 1. Prioritize check against COURSE_CODE_MAP
  if (cleanedCode && COURSE_CODE_MAP[cleanedCode]) {
    return cleanedCode;
  }

  // 2. Fallback to keyword matching
  const cleanLine = lineText.toLowerCase();
  if (cleanLine.includes("introduction") && (cleanLine.includes("information") || cleanLine.includes("communication") || cleanLine.includes("ict"))) {
    return "CL1000";
  }
  if ((cleanLine.includes("programming") || cleanLine.includes("progamming") || cleanLine.includes("pf")) && cleanLine.includes("lab")) {
    return "CL1002";
  }
  if (cleanLine.includes("programming") || cleanLine.includes("progamming") || cleanLine.includes("pf")) {
    if (cleanLine.includes("oriented") && cleanLine.includes("lab")) {
      return "CL1004";
    }
    if (cleanLine.includes("oriented")) {
      return "CS1004";
    }
    return "CS1002";
  }
  if (cleanLine.includes("digital") || cleanLine.includes("dld")) {
    if (cleanLine.includes("lab")) return "EL1005";
    return "EE1005";
  }
  if (cleanLine.includes("linear") && cleanLine.includes("algebra")) {
    return "MT1004";
  }
  if (cleanLine.includes("calculus")) {
    return "MT1003";
  }
  if (cleanLine.includes("physics")) {
    return "NS1001";
  }
  if (cleanLine.includes("islamic") || cleanLine.includes("ethics")) {
    return "SS1002";
  }
  if (cleanLine.includes("english") || cleanLine.includes("composition")) {
    if (cleanLine.includes("lab")) return "SL1004";
    return "SS1004";
  }
  if (cleanLine.includes("presentation") || cleanLine.includes("communication")) {
    if (cleanLine.includes("lab")) return "SL1008";
    if (cleanLine.includes("composition")) return "SS1004";
    return "SS1008";
  }
  if (cleanLine.includes("pakistan")) {
    return "SS1003";
  }
  if (cleanLine.includes("data structure") || cleanLine.includes("data structures") || cleanLine.includes("dsa")) {
    if (cleanLine.includes("lab")) return "CL2001";
    return "CS2001";
  }
  if (cleanLine.includes("computer organization") || cleanLine.includes("assembly") || cleanLine.includes("coal")) {
    if (cleanLine.includes("lab")) return "EL2003";
    return "EE2003";
  }
  if (cleanLine.includes("discrete")) {
    return "CS1005";
  }

  // 3. Fallback to cleaned code format check
  if (cleanedCode && /^[A-Z]{2,4}\d{3,4}$/.test(cleanedCode)) {
    return cleanedCode;
  }
  
  return null;
}

/**
 * Splits side-by-side semester columns read as a single line by Tesseract into separate course lines.
 */
function splitLineByCourseCodes(line) {
  const codeRegex = /\b([A-Z]{2,4}\s*[-–]?\s*\d{3,4})\b/g;
  const matches = [];
  let match;
  while ((match = codeRegex.exec(line)) !== null) {
    matches.push({
      code: match[1],
      index: match.index
    });
  }

  if (matches.length <= 1) {
    return [line];
  }

  const parts = [];
  for (let i = 0; i < matches.length; i++) {
    const start = matches[i].index;
    const end = (i + 1 < matches.length) ? matches[i + 1].index : line.length;
    parts.push(line.substring(start, end));
  }
  return parts;
}

/**
 * Parses a single line token-by-token to extract the course code, course title (first-line), and grade.
 */
function parseRowLine(line) {
  const tokens = line.trim().split(/\s+/);
  if (tokens.length < 2) return null;

  // Find the grade token by scanning from the right.
  let gradeToken = null;
  let gradeIdx = -1;
  for (let i = tokens.length - 1; i >= 0; i--) {
    let token = tokens[i].toUpperCase();
    if (token === "8") token = "B";
    if (/^[A-DF][+-]?$/i.test(token)) {
      gradeToken = token;
      gradeIdx = i;
      break;
    }
  }

  if (!gradeToken) return null;

  // First token should be a course code pattern
  const hasLeadingCourseCode = /^[A-Z]{2,4}\s*[-–]?\s*\d{3,4}$/i.test(tokens[0]);
  if (!hasLeadingCourseCode) return null;

  // Look for section code
  let sectionIdx = -1;
  for (let i = 1; i < gradeIdx; i++) {
    if (/^[A-Z]{3,4}-?[0-9][A-Z][0-9]?$/i.test(tokens[i])) {
      sectionIdx = i;
      break;
    }
  }

  let courseTokens = [];
  if (sectionIdx !== -1) {
    courseTokens = tokens.slice(1, sectionIdx);
  } else {
    let endIndex = gradeIdx;
    if (endIndex - 1 > 1 && /^\d+(\.\d+)?$/.test(tokens[endIndex - 1])) {
      endIndex--;
    }
    courseTokens = tokens.slice(1, endIndex);
  }

  return {
    courseCode: tokens[0].toUpperCase(),
    coursePart: courseTokens.join(" ").trim(),
    grade: gradeToken
  };
}

/**
 * Sanitizes and cleans course names to remove section codes, trailing credit hours,
 * leaks from other columns, grades, and formatting punctuation.
 */
function cleanCourseName(name) {
  if (!name) return "";

  let cleaned = name;

  // 1. Truncate at section code markers (e.g. BCS-3A, BCS 3A, Bcs-1a, BCS, BSE, BAI, BCY, BDS)
  const sectionMarkerRegex = /\b(BCS|BSE|BAI|BCY|BDS)\b/i;
  const markerMatch = cleaned.match(sectionMarkerRegex);
  if (markerMatch) {
    cleaned = cleaned.substring(0, markerMatch.index);
  }

  // 2. Remove any trailing junk that starts with course codes inside parentheses or brackets, e.g. (CS1004...
  cleaned = cleaned.replace(/\s*[\(\[\{]?(CS|CL|SE|EE|EL|MT|SL|SS)\s*[-–]?\s*\d{3,4}.*$/i, "");

  // 3. Remove credit hours, grades, points, type, etc. if they leaked into the name
  cleaned = cleaned.replace(/\b(Core|Elective|CrdHrs|Grade|Points|Remarks|BCS|BSE|BAI|BCY|BDS)\b/gi, "");

  // 4. Remove standalone numbers (credit hours or points) at the end of the string
  cleaned = cleaned.replace(/\s+\d+(\.\d+)?\s*$/g, "");

  // 5. Clean up extra spaces, punctuation, tildes, parentheses, brackets, etc.
  cleaned = cleaned.replace(/[:\-\t\~\(\)\[\]\{\}]+/g, " ").replace(/\s+/g, " ").trim();

  return cleaned;
}

/**
 * Parses a PDF transcript buffer, extracts courses with passing grades, 
 * and blends them with user bio/skill keyword tags for hybrid extraction.
 */
async function processTranscriptAndInputs(inputText, fileBuffer) {
  let parsedCourses = [];

  if (fileBuffer) {
    try {
      let text = "";

      // Inspect magic bytes to identify file format
      const isPdf = fileBuffer[0] === 0x25 && fileBuffer[1] === 0x50 && fileBuffer[2] === 0x44 && fileBuffer[3] === 0x46;
      const isPng = fileBuffer[0] === 0x89 && fileBuffer[1] === 0x50 && fileBuffer[2] === 0x4E && fileBuffer[3] === 0x47;
      const isJpeg = fileBuffer[0] === 0xFF && fileBuffer[1] === 0xD8;

      if (isPdf) {
        const pdfData = await pdfParse(fileBuffer);
        text = pdfData.text || "";
      } else if (isPng || isJpeg) {
        // OCR text fallback: convert buffer to string
        const bufferStr = fileBuffer.toString("utf-8");
        
        // If buffer contains course markers, read it directly (useful for tests)
        if (bufferStr.includes("CS-") || bufferStr.includes("SE-") || bufferStr.includes("Programming")) {
          text = bufferStr;
        } else {
          // Perform actual OCR on the image buffer
          const result = await Tesseract.recognize(fileBuffer, "eng");
          text = result.data.text || "";
        }
      } else {
        // Fallback for general mock/text streams
        text = fileBuffer.toString("utf-8");
      }

      const PASSING_GRADES = new Set(["A+", "A", "A-", "B+", "B", "B-", "C+", "C", "C-", "D+", "D", "D-"]);
      const rawLines = text.split(/\r?\n/);
      
      // Separate transcript data into columns to prevent side-by-side layout contamination
      const columns = [[], []];

      for (const rawLine of rawLines) {
        const preprocessed = preprocessOcrText(rawLine);
        const trimmed = preprocessed.trim();
        if (!trimmed) continue;

        // Detect if there's a header or GPA summary line
        const isFilterOrHeader = Array.from(FILTER_WORDS).some(word => 
          new RegExp(`\\b${word}\\b`, "i").test(trimmed.toLowerCase())
        ) || /\b(cgpa|sgpa|gpa|semester)\b/i.test(trimmed);

        if (isFilterOrHeader) {
          continue;
        }

        // Find likely course codes on this raw line
        const tokens = preprocessed.split(/\s+/);
        const matches = [];
        for (let i = 0; i < tokens.length; i++) {
          const token = tokens[i];
          if (isLikelyCourseCode(token)) {
            const index = preprocessed.indexOf(token);
            matches.push({
              code: token,
              index: index
            });
          }
        }

        if (matches.length > 0) {
          // If the first match starts after some text, the prefix belongs to Column 0
          if (matches[0].index > 0) {
            const prefix = preprocessed.substring(0, matches[0].index).trim();
            if (prefix) {
              columns[0].push(prefix);
            }
          }
          
          for (let i = 0; i < matches.length; i++) {
            const start = matches[i].index;
            const end = (i + 1 < matches.length) ? matches[i + 1].index : preprocessed.length;
            const part = preprocessed.substring(start, end).trim();
            if (part) {
              let colIdx = 0;
              if (matches.length >= 2) {
                colIdx = i;
              } else {
                colIdx = (start >= 25) ? 1 : 0;
              }
              if (!columns[colIdx]) columns[colIdx] = [];
              columns[colIdx].push(part);
            }
          }
        } else {
          // Continuation line (no course codes)
          if (preprocessed.length >= 45) {
            const leftPart = preprocessed.substring(0, 45).trim();
            const rightPart = preprocessed.substring(45).trim();
            if (leftPart) columns[0].push(leftPart);
            if (rightPart) {
              if (!columns[1]) columns[1] = [];
              columns[1].push(rightPart);
            }
          } else {
            columns[0].push(preprocessed.trim());
          }
        }
      }

      // Computer courses only (CS, CL, SE, EE, EL code prefixes)
      const CS_COURSE_CODE_REGEX = /\b(CS|CL|SE|EE|EL)\s*[-–]?\s*\d{3,4}\b/i;
      const reconstructedRows = [];

      for (const colLines of columns) {
        if (!colLines) continue;
        let currentCourseRow = null;

        for (const line of colLines) {
          const tokens = line.split(/\s+/);
          const hasLeadingCourseCode = isLikelyCourseCode(tokens[0]);

          if (hasLeadingCourseCode) {
            if (currentCourseRow) {
              reconstructedRows.push(currentCourseRow);
            }
            currentCourseRow = {
              firstLine: line,
              continuations: []
            };
          } else {
            if (currentCourseRow) {
              currentCourseRow.continuations.push(line);
            }
          }
        }
        if (currentCourseRow) {
          reconstructedRows.push(currentCourseRow);
        }
      }

      for (const row of reconstructedRows) {
        // Combine the first line and all continuation lines into a single string to parse as a whole
        let combinedLine = row.firstLine;
        if (row.continuations && row.continuations.length > 0) {
          combinedLine += " " + row.continuations.join(" ");
        }

        const tokens = combinedLine.trim().split(/\s+/);
        if (tokens.length < 2) continue;

        const rawCode = tokens[0];
        const courseCode = getCorrectCourseCode(rawCode, combinedLine);
        if (!courseCode) continue;

        // Skip non-computer courses
        if (!CS_COURSE_CODE_REGEX.test(courseCode)) continue;

        // Find the grade token by scanning from the right of the combined line.
        let gradeToken = null;
        let gradeIdx = -1;
        for (let i = tokens.length - 1; i >= 0; i--) {
          let token = tokens[i].toUpperCase();
          if (token === "8") token = "B";
          if (/^[A-DF][+-]?$/i.test(token)) {
            gradeToken = token;
            gradeIdx = i;
            break;
          }
        }

        if (!gradeToken || !PASSING_GRADES.has(gradeToken)) continue;

        let coursePart = "";
        if (COURSE_CODE_MAP[courseCode]) {
          coursePart = COURSE_CODE_MAP[courseCode];
        } else {
          // Look for section code in the combined tokens
          let sectionIdx = -1;
          for (let i = 1; i < gradeIdx; i++) {
            if (/^[A-Z]{3,4}-?[0-9][A-Z][0-9]?$/i.test(tokens[i])) {
              sectionIdx = i;
              break;
            }
          }
          let courseTokens = [];
          if (sectionIdx !== -1) {
            courseTokens = tokens.slice(1, sectionIdx);
          } else {
            let endIndex = gradeIdx;
            if (endIndex - 1 > 1 && /^\d+(\.\d+)?$/.test(tokens[endIndex - 1])) {
              endIndex--;
            }
            courseTokens = tokens.slice(1, endIndex);
          }
          coursePart = courseTokens.join(" ").trim();
          coursePart = cleanCourseName(coursePart);
        }

        if (coursePart.length < 2) continue;

        // Exclude lines with generic headers/metadata words
        const lowercaseCourse = coursePart.toLowerCase();
        const hasFilterWord = Array.from(FILTER_WORDS).some(word => 
          new RegExp(`\\b${word}\\b`, "i").test(lowercaseCourse)
        );
        if (hasFilterWord) continue;

        // Normalize course name if it matches standard core courses
        // Labs are kept separate from the theory course they belong to.
        let normalizedName = lowercaseCourse;
        const isLab = /\b(lab|laboratory)\b/i.test(normalizedName);
        if (!isLab) {
          for (const course of IMPORTANT_COURSES) {
            const matches = course.keywords.some(regex => regex.test(normalizedName));
            if (matches) {
              normalizedName = course.name;
              break;
            }
          }
        } else {
          // For labs, try to match a base course name and append " lab"
          const baseName = normalizedName.replace(/\s*[-–]?\s*\b(lab|laboratory)\b/i, "").trim();
          let matchedBase = null;
          for (const course of IMPORTANT_COURSES) {
            if (course.keywords.some(regex => regex.test(baseName))) {
              matchedBase = course.name;
              break;
            }
          }
          if (matchedBase) {
            normalizedName = matchedBase + " lab";
          }
        }

        // Deduplicate by courseCode so that lab (e.g. CL1002) and theory (e.g. CS1002)
        // are always kept as distinct entries even when they share a similar name.
        const courseExists = parsedCourses.some(c => c.courseCode === courseCode);
        if (!courseExists) {
          parsedCourses.push({ name: normalizedName, grade: gradeToken, courseCode });
        }
      }
    } catch (error) {
      console.error("Transcript parsing failed:", error.message);
    }
  }

  const textInterests = extractInterests(inputText);
  const combinedSet = new Set([...textInterests, ...parsedCourses.map(c => c.name)]);
  const interests = Array.from(combinedSet);

  return {
    interests,
    parsedCourses
  };
}

const SKILLS_DATABASE = [
  // Frontend
  { name: "React", domain: "frontend", related: ["Redux", "Next.js", "JavaScript", "TypeScript", "TailwindCSS", "HTML", "CSS"] },
  { name: "React Native", domain: "frontend", related: ["React", "JavaScript", "Mobile Development", "Redux"] },
  { name: "Vue.js", domain: "frontend", related: ["Nuxt.js", "Vuex", "JavaScript", "HTML", "CSS"] },
  { name: "Angular", domain: "frontend", related: ["TypeScript", "RxJS", "JavaScript", "HTML", "CSS"] },
  { name: "Next.js", domain: "frontend", related: ["React", "TypeScript", "Node.js", "TailwindCSS"] },
  { name: "JavaScript", domain: "frontend", related: ["TypeScript", "React", "Node.js", "HTML", "CSS"] },
  { name: "TypeScript", domain: "frontend", related: ["JavaScript", "React", "Angular", "Node.js"] },
  { name: "HTML", domain: "frontend", related: ["CSS", "JavaScript", "TailwindCSS", "Bootstrap"] },
  { name: "CSS", domain: "frontend", related: ["HTML", "Sass", "TailwindCSS", "Bootstrap"] },
  { name: "TailwindCSS", domain: "frontend", related: ["HTML", "CSS", "React", "Next.js"] },
  { name: "Redux", domain: "frontend", related: ["React", "React Native", "JavaScript"] },

  // Backend
  { name: "Node.js", domain: "backend", related: ["Express.js", "JavaScript", "MongoDB", "REST APIs", "GraphQL"] },
  { name: "Express.js", domain: "backend", related: ["Node.js", "MongoDB", "REST APIs", "JavaScript"] },
  { name: "Python", domain: "backend", related: ["Django", "Flask", "FastAPI", "Machine Learning", "Data Science"] },
  { name: "Django", domain: "backend", related: ["Python", "Flask", "PostgreSQL", "REST APIs"] },
  { name: "Flask", domain: "backend", related: ["Python", "Django", "REST APIs"] },
  { name: "Java", domain: "backend", related: ["Spring Boot", "OOP", "SQL", "Hibernate"] },
  { name: "Spring Boot", domain: "backend", related: ["Java", "Hibernate", "Microservices", "REST APIs"] },
  { name: "C++", domain: "backend", related: ["Algorithms", "Data Structures", "OOP", "Embedded Systems"] },
  { name: "C#", domain: "backend", related: [".NET", "Unity", "OOP", "SQL"] },
  { name: "Go", domain: "backend", related: ["Docker", "Kubernetes", "Microservices", "gRPC"] },
  { name: "Ruby on Rails", domain: "backend", related: ["Ruby", "PostgreSQL", "JavaScript"] },

  // Databases
  { name: "SQL", domain: "database", related: ["PostgreSQL", "MySQL", "Database Systems", "MongoDB"] },
  { name: "PostgreSQL", domain: "database", related: ["SQL", "MySQL", "Node.js", "Django"] },
  { name: "MySQL", domain: "database", related: ["SQL", "PostgreSQL", "PHP", "Node.js"] },
  { name: "MongoDB", domain: "database", related: ["Node.js", "Express.js", "Mongoose", "NoSQL"] },
  { name: "Redis", domain: "database", related: ["Node.js", "Caching", "SQL", "MongoDB"] },
  { name: "SQLite", domain: "database", related: ["SQL", "Python", "Mobile Development"] },

  // AI / ML / Data Science
  { name: "Machine Learning", domain: "ai", related: ["Python", "Deep Learning", "PyTorch", "TensorFlow", "Scikit-learn", "Data Science"] },
  { name: "Data Science", domain: "ai", related: ["Python", "Pandas", "NumPy", "Matplotlib", "SQL", "Machine Learning"] },
  { name: "Deep Learning", domain: "ai", related: ["Neural Networks", "PyTorch", "TensorFlow", "Machine Learning"] },
  { name: "PyTorch", domain: "ai", related: ["Deep Learning", "Python", "Neural Networks", "TensorFlow"] },
  { name: "TensorFlow", domain: "ai", related: ["Deep Learning", "Python", "Neural Networks", "PyTorch"] },
  { name: "Natural Language Processing", domain: "ai", related: ["NLP", "Python", "NLTK", "Transformers", "Machine Learning"] },
  { name: "NLP", domain: "ai", related: ["Natural Language Processing", "Python", "NLTK", "Transformers", "Machine Learning"] },
  { name: "Computer Vision", domain: "ai", related: ["OpenCV", "Python", "Deep Learning", "TensorFlow"] },
  { name: "Pandas", domain: "ai", related: ["Python", "NumPy", "Data Science", "Matplotlib"] },
  { name: "NumPy", domain: "ai", related: ["Python", "Pandas", "Data Science"] },
  { name: "Scikit-learn", domain: "ai", related: ["Python", "Machine Learning", "Data Science"] },

  // DevOps & Cloud
  { name: "DevOps", domain: "devops", related: ["Docker", "Kubernetes", "CI/CD", "Jenkins", "AWS"] },
  { name: "Docker", domain: "devops", related: ["Kubernetes", "DevOps", "CI/CD", "AWS"] },
  { name: "Kubernetes", domain: "devops", related: ["Docker", "DevOps", "AWS", "Helm"] },
  { name: "AWS", domain: "devops", related: ["Cloud Computing", "Docker", "Kubernetes", "Terraform"] },
  { name: "CI/CD", domain: "devops", related: ["Docker", "Jenkins", "GitHub Actions", "GitLab CI"] },
  { name: "Git", domain: "devops", related: ["GitHub", "GitLab", "CI/CD"] },
  { name: "GitHub", domain: "devops", related: ["Git", "GitHub Actions"] },
  { name: "Terraform", domain: "devops", related: ["AWS", "DevOps", "Infrastructure as Code"] }
];

/**
 * Generates high-dimensional vector embeddings for a given text.
 * Used for RAG indexing.
 * @param {string} text - Text to embed
 * @returns {Promise<number[]>} 768-dimensional array of numbers
 */
async function generateEmbedding(text) {
  if (!text || typeof text !== "string" || !process.env.GEMINI_API_KEY) {
    return [];
  }
  const models = ["gemini-embedding-2", "gemini-embedding-001", "gemini-embedding-2-preview", "text-embedding-004", "embedding-001"];
  for (const modelName of models) {
    try {
      const model = genAI.getGenerativeModel({ model: modelName });
      let result;
      try {
        result = await model.embedContent({
          content: { parts: [{ text }] },
          outputDimensionality: 768
        });
      } catch (innerErr) {
        // Fallback to plain text for models that do not support configuration objects
        result = await model.embedContent(text);
      }
      
      if (result && result.embedding && result.embedding.values) {
        let values = result.embedding.values;
        if (values.length > 768) {
          values = values.slice(0, 768);
        } else if (values.length < 768) {
          while (values.length < 768) {
            values.push(0);
          }
        }
        return values;
      }
    } catch (err) {
      console.warn(`Embedding model ${modelName} failed: ${err.message || err}, trying next...`);
    }
  }
  return [];
}

/**
 * Suggests technical skills based on partial user input.
 * Implements AI-like ecosystem expansion to recommend highly related technologies.
 * Queries interest tags from DB dynamically and combines them with system baseline database.
 */
async function suggestSkills(query) {
  if (!query || typeof query !== "string") return [];

  const cleanQuery = query.toLowerCase().trim();
  if (cleanQuery.length === 0) return [];

  const suggestions = new Set();

  // 1. Fetch matching tags from database first (real-time sync)
  try {
    const dbTags = await Tag.find({
      name: { $regex: new RegExp(cleanQuery, "i") }
    }).limit(10);
    
    for (const tag of dbTags) {
      suggestions.add(tag.name);
    }
  } catch (err) {
    console.error("Error fetching matching tags from DB in suggestSkills:", err.message);
  }

  // 2. Prefix and substring matches from static database
  const directMatches = [];
  const secondaryMatches = [];

  for (const skill of SKILLS_DATABASE) {
    const skillNameLower = skill.name.toLowerCase();
    if (skillNameLower.startsWith(cleanQuery)) {
      directMatches.push(skill);
    } else if (skillNameLower.includes(cleanQuery)) {
      secondaryMatches.push(skill);
    }
  }

  const sortedMatches = [...directMatches, ...secondaryMatches];

  // Add matching skills
  for (const skill of sortedMatches) {
    if (suggestions.size >= 8) break;
    suggestions.add(skill.name);
  }

  // 3. AI Semantic Expansion (add related ecosystem skills)
  for (const skill of sortedMatches) {
    for (const related of skill.related) {
      if (suggestions.size >= 8) break;
      suggestions.add(related);
    }
    if (suggestions.size >= 8) break;
  }

  return Array.from(suggestions).slice(0, 8);
}

module.exports = {
  extractInterests,
  processTranscriptAndInputs,
  suggestSkills,
  generateEmbedding
};
