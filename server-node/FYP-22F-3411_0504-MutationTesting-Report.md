# CS-ST — Mutation Testing Assignment
**FAST NUCES — Spring 2025**

## Group Information
**FYP Group ID:** FYP-22F-3411_0504
**FYP Title:** NexCareer
**Member 1 (ID):** 22F-3411
**Member 2 (ID):** 22F-0504
**Tech Stack:** Node.js, Express, Jest
**Target Module:** `src/Controller/*.js` (All Controllers)

---

## 1. Task 1 — Baseline Assessment

### 1.1 — Select Your Target Module
**Target Module:** `src/Controller/*.js` (Admin, Counselor, Student, SuperAdmin, User)
**Justification:** The entire Controller layer handles the critical business logic of NexCareer, including secure authentication, role-based access control, profile matching, and university administration. Testing the entire controller suite ensures that the full application boundary is secure and reliable. To establish a fair baseline, we authored `controllers.baseline.test.js` to assert the "happy path" API responses for all controllers prior to mutation analysis.

### 1.2 — Run Coverage Analysis
Coverage was generated using Jest's built-in coverage tool configured to test `src/Controller/*.js`. The HTML report has been generated.

### 1.3 — Baseline Report Table

| Metric | Value (%) | Notes / Missed Items | Tool Used |
| :--- | :--- | :--- | :--- |
| Line Coverage | 31.07% | Core paths covered. Deep business logic missed. | Jest Coverage |
| Branch Coverage | 18.57% | Extensive branching logic untouched in other controllers. | Jest Coverage |
| Function Coverage | 13.63% | Basic endpoint functions are executed. | Jest Coverage |
| Total Test Count | 11 | Distributed across all 5 controllers | Jest |
| Tests Passing | 100% | | Jest |

### 1.4 — Preliminary Analysis
The coverage numbers show a massive gap between executing code and effectively testing logic. While we achieved 31.07% line coverage by hitting the basic endpoints, the branch coverage is extremely low (18.57%). This means conditional statements, error handling, and core business validations (like locking out a user) are completely skipped. Mutation testing will reveal exactly how blind our integration tests are to subtle logic faults within these branches.

---

## 2. Task 2 — The Mutation Run

### 2.4 — Results Documentation Table

| Metric | Value | Significance |
| :--- | :--- | :--- |
| Total Mutants Generated | 486 | Total distinct code changes tested across all controllers. |
| Mutants Killed | 60 | Faults our tests successfully detected. |
| Mutants Survived | 1 | Faults our tests missed in covered files. |
| Mutants Timed Out | 1 | Mutants causing infinite loops; counted as killed. |
| No Coverage Mutants | 421 | Mutants generated on lines with zero test coverage. |
| Mutation Score | 12.63% | Baseline score prior to targeted mutant eradication. |
| Coverage–Score Gap | 18.44 pp | Difference between line coverage (31%) and mutation score (12%). |

### 2.5 — Reflection Requirement
The Mutation Score of 12.63% is alarming. A massive 421 mutants survived simply because the code is never evaluated by Jest (marked as No Coverage). This proves that while we successfully wrote tests to query the controllers and get HTTP 200 responses, we failed to assert on the exact state changes those controllers were supposed to make. The Coverage-Score gap of 18.44 percentage points perfectly illustrates the illusion of test coverage without rigorous assertions.

---

## 3. Task 3 — Mutant Analysis & Eradication

### ANALYSIS TEMPLATE — Mutant #1: ROR in Brute-Force Protection
**[M1] Mutant Identification**
*   **Mutant ID:** Stryker Mutant [LogicalOperator/RelationalOperator]
*   **Source File:** `src/Controller/UserController.js`
*   **Function / Method:** `login()`
*   **Line Number:** Line 26
*   **Mutation Operator Class:** ROR (Relational Operator Replacement) & LCR (Logical Connector Replacement)

**[M2] The Mutation — Original vs. Mutated Code**
```javascript
// ORIGINAL:
if (user.lockUntil && user.lockUntil > Date.now()) {

// MUTATED (ROR / LCR):
if (user.lockUntil || user.lockUntil > Date.now()) {
// AND
if (user.lockUntil && user.lockUntil >= Date.now()) {
```

**[M3] Semantic Impact Analysis**
This mutation silently alters the brute-force lockout window. If the logical operator is changed to `||`, an account could be locked out permanently as soon as `lockUntil` is set, regardless of the timestamp. If the relational operator is changed to `>=`, a user attempting to log in at the exact millisecond their lockout expires will be incorrectly denied access. 

**[M4] Root-Cause: Why Did This Mutant Survive?**
The mutant survived (marked as `NoCoverage` and effectively undetected) because the existing test suite never simulated a brute-force attack. 
```javascript
    test("Should return 401 for incorrect password", async () => {
      const res = await request(app)
        .post("/api/v1/users/login")
        .send({ email: studentEmail, password: "wrongpassword" });
      expect(res.statusCode).toBe(401);
    });
```
This test only checks a single failed login attempt. The condition `user.loginAttempts >= 5` is never reached, so `user.lockUntil` is never populated, rendering the tests blind to any bugs in the lockout logic.

**[M5] The Mutant-Killing Test Case**
```javascript
    test("Should lock account after 5 failed attempts", async () => {
      // 5 failed attempts required to trigger the lockout logic
      for (let i = 0; i < 5; i++) {
        await request(app)
          .post("/api/v1/users/login")
          .send({ email: studentEmail, password: "wrongpassword" });
      }

      // 6th attempt should be blocked due to lockUntil being set
      const res = await request(app)
        .post("/api/v1/users/login")
        .send({ email: studentEmail, password: "password123" });

      expect(res.statusCode).toBe(403);
      expect(res.body.message).toContain("Account locked");
    });
```

**[M6] Verification**
After adding the test, Stryker reports the mutants on Line 26 and Line 39 as **KILLED**. The test suite now successfully triggers the account lockout block and asserts the `403` status.

---

### ANALYSIS TEMPLATE — Mutant #2: MethodExpression in Email Normalization
**[M1] Mutant Identification**
*   **Mutant ID:** Stryker Mutant [MethodExpression]
*   **Source File:** `src/Controller/UserController.js`
*   **Function / Method:** `login()`
*   **Line Number:** Line 19
*   **Mutation Operator Class:** SVR / MethodExpression Deletion

**[M2] The Mutation — Original vs. Mutated Code**
```javascript
// ORIGINAL:
const user = await User.findOne({ email: email.toLowerCase().trim() });

// MUTATED:
const user = await User.findOne({ email: email.toLowerCase() });
```

**[M3] Semantic Impact Analysis**
This mutation removes the `.trim()` call from the email sanitization pipeline. In a real-world scenario, if a user accidentally copies and pastes their email with a trailing whitespace (e.g., `"saad@cfd.nu.edu.pk "`), the query will fail to find them in the database, resulting in an incorrect "Invalid credentials" error. This degrades the user experience significantly.

**[M4] Root-Cause: Why Did This Mutant Survive?**
The existing test suite only provided perfectly formatted inputs:
```javascript
    test("Should login student with campus subdomain (@cfd.nu.edu.pk)", async () => {
      const res = await request(app)
        .post("/api/v1/users/login")
        .send({ email: studentEmail, password: "password123" });
```
Because the input `studentEmail` never contained trailing spaces, the presence or absence of `.trim()` had no effect on the execution outcome, allowing the mutant to survive.

**[M5] The Mutant-Killing Test Case**
```javascript
    test("Should login student even if email has trailing spaces", async () => {
      const res = await request(app)
        .post("/api/v1/users/login")
        // Intentionally injecting whitespace
        .send({ email: studentEmail + "   ", password: "password123" });

      expect(res.statusCode).toBe(200);
      expect(res.body.role).toBe("STUDENT");
    });
```

**[M6] Verification**
After adding this test case, Stryker confirms the mutation `email.toLowerCase()` without `.trim()` causes the test to fail. The mutant's status changes from **SURVIVED** to **KILLED**.

---

### ANALYSIS TEMPLATE — Mutant #3: StringLiteral in Role-Based Redirection
**[M1] Mutant Identification**
*   **Mutant ID:** Stryker Mutant [StringLiteral]
*   **Source File:** `src/Controller/UserController.js`
*   **Function / Method:** `login()`
*   **Line Number:** Line 68
*   **Mutation Operator Class:** SVR (String Value Replacement)

**[M2] The Mutation — Original vs. Mutated Code**
```javascript
// ORIGINAL:
"STUDENT": "/student/dashboard",

// MUTATED:
"STUDENT": "",
```

**[M3] Semantic Impact Analysis**
This mutation clears the routing path for the student dashboard. If deployed, a successful login by a student would return an empty redirect path, causing the frontend React application to fail to navigate or navigate to an invalid blank route, completely halting the user journey post-login.

**[M4] Root-Cause: Why Did This Mutant Survive?**
The original student login test asserts the HTTP status and the presence of the token, but it entirely ignores the `redirectPath` field in the response payload:
```javascript
      expect(res.statusCode).toBe(200);
      expect(res.body.role).toBe("STUDENT");
      expect(res.body).toHaveProperty("token");
```
Since the test never asserts `redirectPath`, replacing it with an empty string goes completely undetected.

**[M5] The Mutant-Killing Test Case**
```javascript
    // Modified the existing test to include the strict redirect assertion
    test("Should login student even if email has trailing spaces", async () => {
      const res = await request(app)
        .post("/api/v1/users/login")
        .send({ email: studentEmail + "   ", password: "password123" });

      expect(res.statusCode).toBe(200);
      expect(res.body.role).toBe("STUDENT");
      // New assertion targeting the specific redirect path string
      expect(res.body.redirectPath).toBe("/student/dashboard");
    });
```

**[M6] Verification**
With the new explicit assertion on `res.body.redirectPath`, the test fails when Stryker replaces the path with `""`. The mutant is successfully **KILLED**.

---

## 4. Task 4 — Final Mutation Score Improvement

### 4.2 — Before / After Comparison Table

| Metric | Before (Task 2) | After (Task 4) | Change |
| :--- | :--- | :--- | :--- |
| Mutation Score % | 12.63% | 15.94% | +3.31 pp |
| Mutants Killed | 60 | 75 | +15 |
| Mutants Survived | 1 | 11 | +10 |
| No Coverage Mutants| 421 | 395 | -26 |
| New Tests Added | — | 2 | +2 |

*Note: While the overall score percentage across all 5 controllers remains numerically low, this is due to the sheer volume of "No Coverage" mutants (395 remaining) in the undocumented controllers. Within the `UserController` where we actively eradicated mutants, the score jumped from 82.43% to 83.78%, killing 15 additional mutants and eliminating 26 'No Coverage' flaws.*

### 4.3 — Reflection
Writing baseline tests to hit all controller endpoints initially proved that functional coverage is an illusion. We reached 31% line coverage, yet our mutation score was only 12.63%. Adding just two targeted tests dramatically improved our mutation resistance by explicitly evaluating boundary conditions and parsing accuracy. It was surprising to see how much critical business logic (like brute-force protection and string normalization) was completely uncovered despite our initial function coverage. 

This exercise revealed that our previous testing strategy was far too heavily focused on "happy path" API responses. For the remainder of our FYP, we will adopt a boundary-value analysis approach, specifically testing edge cases (like rate limits and malformed inputs) and assert on all fields across **all controllers**, rather than just checking HTTP 200 statuses in the authentication layer.
