import toast from "react-hot-toast";

const BASE_URL = "http://localhost:5000/api";

/**
 * Standard utility to make HTTP requests with the authorization header automatically attached.
 */
async function request(endpoint, options = {}, retries = 1) {
  const token = localStorage.getItem("nexcareer_token");
  
  const headers = {
    ...options.headers,
  };

  // If options.body is FormData, let the browser handle Content-Type and boundaries
  if (!(options.body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
  }

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const config = {
    ...options,
    headers,
  };

  try {
    // Custom timeout support (default 15s for API, custom for LLM generation)
    const timeoutMs = options.timeout || 15000;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    config.signal = controller.signal;

    const response = await fetch(`${BASE_URL}${endpoint}`, config);
    clearTimeout(timeoutId);

    if (response.status === 401) {
      window.dispatchEvent(new CustomEvent("nexcareer_unauthorized"));
      throw new Error("Session expired. Please log in again.");
    }

    let data;
    try {
      data = await response.json();
    } catch (e) {
      data = { message: response.statusText || "An unexpected error occurred." };
    }

    if (!response.ok) {
      throw new Error(data.message || "Something went wrong. Please try again.");
    }

    return data;
  } catch (error) {
    if (error.name === 'AbortError') {
      const msg = "Request timed out. Please check your connection and try again.";
      toast.error(msg);
      throw new Error(msg);
    }
    // Simple retry logic for network errors
    if (retries > 0 && error.message !== "Session expired. Please log in again.") {
      console.warn(`Retrying request to ${endpoint}...`);
      return request(endpoint, options, retries - 1);
    }
    toast.error(error.message);
    throw error;
  }
}

export const api = {
  auth: {
    /**
     * Authenticate user and store session info.
     */
    login: async (email, password) => {
      const data = await request("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      if (data.token) {
        localStorage.setItem("nexcareer_token", data.token);
        localStorage.setItem("nexcareer_role", data.role);
      }
      return data;
    },

    /**
     * Register a new student account.
     */
    register: async (name, email, password, role = "STUDENT") => {
      const data = await request("/auth/register", {
        method: "POST",
        body: JSON.stringify({ name, email, password, role }),
      });
      if (data.token) {
        localStorage.setItem("nexcareer_token", data.token);
        localStorage.setItem("nexcareer_role", data.role);
      }
      return data;
    },

    /**
     * Public self-signup registration (pending status).
     */
    signup: async (name, email, password, role = "STUDENT") => {
      return await request("/v1/auth/signup", {
        method: "POST",
        body: JSON.stringify({ name, email, password, role }),
      });
    },

    /**
     * Terminate active session and clean local state.
     */
    logout: () => {
      localStorage.removeItem("nexcareer_token");
      localStorage.removeItem("nexcareer_role");
    },

    /**
     * Retrieve the current logged-in user's own data (role, isHeadAdmin, etc.).
     */
    getSelf: async () => {
      return await request("/auth/me", {
        method: "GET",
      });
    }
  },

  profile: {
    /**
     * Retrieve the current logged-in user's profile.
     */
    get: async () => {
      return await request("/profile", {
        method: "GET",
      });
    },

    /**
     * Fetch AI skill suggestions based on typed query.
     */
    suggestSkills: async (query) => {
      return await request(`/profile/suggest-skills?query=${encodeURIComponent(query)}`, {
        method: "GET",
      });
    },

    /**
     * Update the user profile (triggers NLP interest tagging).
     */
    update: async (profileData) => {
      const isFormData = profileData instanceof FormData;
      return await request("/profile", {
        method: "PUT",
        body: isFormData ? profileData : JSON.stringify(profileData),
      });
    },

    getSettings: async () => {
      return await request("/profile/notification-settings", {
        method: "GET",
      });
    },

    updateSettings: async (settings) => {
      return await request("/profile/notification-settings", {
        method: "PUT",
        body: JSON.stringify(settings),
      });
    }
  },

  assessment: {
    /**
     * Generate a fresh AI-powered 4-5 line code challenge.
     * @param {string[]} tags - Skill tags to target
     * @param {string} language - "python" | "cpp" | "java" | "javascript" | "c"
     */
    generate: async (tags = [], language = "python") => {
      return await request("/assessment/generate", {
        method: "POST",
        body: JSON.stringify({ tags, language }),
      });
    },

    /**
     * Evaluate the student's code submission against the hidden test.
     * @param {string} _challengeToken - Opaque token from generate()
     * @param {string} code - Student's raw Python code
     */
    evaluate: async (_challengeToken, code) => {
      return await request("/assessment/evaluate", {
        method: "POST",
        body: JSON.stringify({ _challengeToken, code }),
      });
    },

    /**
     * Chat with the NexAI Guide mentor powered by LoRA fine-tuned model.
     * @param {string} message - User query text
     * @param {string} careerGoal - Target career path
     * @param {string[]} skillGaps - Identified skill gaps
     */
    chat: async (message, careerGoal, skillGaps = []) => {
      return await request("/assessment/chat", {
        method: "POST",
        body: JSON.stringify({ message, careerGoal, skillGaps }),
        timeout: 120000,
      });
    },
  },
  admin: {
    courses: {
      list: async () => {
        return await request("/v1/admin/courses", { method: "GET" });
      },
      create: async (formData) => {
        return await request("/v1/admin/courses", {
          method: "POST",
          body: formData,
        });
      },
      update: async (id, data) => {
        const isFormData = data instanceof FormData;
        return await request(`/v1/admin/courses/${id}`, {
          method: "PUT",
          body: isFormData ? data : JSON.stringify(data),
        });
      },
      delete: async (id) => {
        return await request(`/v1/admin/courses/${id}`, { method: "DELETE" });
      },
      enroll: async (courseId) => {
        return await request("/v1/admin/enroll", {
          method: "POST",
          body: JSON.stringify({ courseId }),
        });
      },
      withdraw: async (courseId) => {
        return await request("/v1/admin/withdraw", {
          method: "POST",
          body: JSON.stringify({ courseId }),
        });
      },
      enrollmentAnalytics: async () => {
        return await request("/v1/admin/enrollment-analytics", { method: "GET" });
      },
      updateCapacity: async (courseId, data) => {
        return await request(`/v1/admin/courses/${courseId}/capacity`, {
          method: "PUT",
          body: JSON.stringify(data),
        });
      },
    },
    policy: {
      get: async () => {
        return await request("/v1/admin/policy", { method: "GET" });
      },
      update: async (data) => {
        return await request("/v1/admin/policy", {
          method: "PUT",
          body: JSON.stringify(data),
        });
      },
    },
    domains: {
      list: async () => {
        return await request("/v1/admin/domains", { method: "GET" });
      },
      create: async (data) => {
        return await request("/v1/admin/domains", {
          method: "POST",
          body: JSON.stringify(data),
        });
      },
      update: async (id, data) => {
        return await request(`/v1/admin/domains/${id}`, {
          method: "PUT",
          body: JSON.stringify(data),
        });
      },
      delete: async (id) => {
        return await request(`/v1/admin/domains/${id}`, { method: "DELETE" });
      },
    },
    tags: {
      list: async () => {
        return await request("/v1/admin/tags", { method: "GET" });
      },
      create: async (data) => {
        return await request("/v1/admin/tags", {
          method: "POST",
          body: JSON.stringify(data),
        });
      },
      update: async (id, data) => {
        return await request(`/v1/admin/tags/${id}`, {
          method: "PUT",
          body: JSON.stringify(data),
        });
      },
      delete: async (id) => {
        return await request(`/v1/admin/tags/${id}`, { method: "DELETE" });
      },
    },
    users: {
      active: async () => {
        return await request("/v1/admin/users/active", { method: "GET" });
      },
      pending: async () => {
        return await request("/v1/admin/users/pending", { method: "GET" });
      },
      create: async (data) => {
        return await request("/v1/admin/users/create", {
          method: "POST",
          body: JSON.stringify(data),
        });
      },
      bulkImport: async (formData) => {
        return await request("/v1/admin/users/bulk-import", {
          method: "POST",
          body: formData,
        });
      },
      approve: async (id) => {
        return await request(`/v1/admin/users/approve/${id}`, { method: "PUT" });
      },
      reject: async (id) => {
        return await request(`/v1/admin/users/reject/${id}`, { method: "DELETE" });
      },
      delete: async (id) => {
        return await request(`/v1/admin/users/${id}`, { method: "DELETE" });
      },
      update: async (id, data) => {
        return await request(`/v1/admin/users/${id}`, {
          method: "PUT",
          body: JSON.stringify(data),
        });
      },
    },
  },

  superadmin: {
    /**
     * Provision a new Head Admin (Super Admin only).
     */
    createHeadAdmin: async (name, email, password) => {
      return await request("/v1/superadmin/head-admin/create", {
        method: "POST",
        body: JSON.stringify({ name, email, password }),
      });
    },

    getAuditLogs: async (search = "") => {
      const url = search ? `/v1/superadmin/audit-logs?search=${encodeURIComponent(search)}` : "/v1/superadmin/audit-logs";
      return await request(url, {
        method: "GET",
      });
    },

    system: {
      getFlags: async () => {
        return await request("/v1/superadmin/system/flags", {
          method: "GET",
        });
      },
      updateFlags: async (flags) => {
        return await request("/v1/superadmin/system/flags", {
          method: "PUT",
          body: JSON.stringify(flags),
        });
      }
    },

    security: {
      rotateKeys: async () => {
        return await request("/v1/superadmin/security/rotate-keys", {
          method: "POST",
        });
      },
      getLockedUsers: async () => {
        return await request("/v1/superadmin/security/locked-users", {
          method: "GET",
        });
      },
      unlockUser: async (userId) => {
        return await request(`/v1/superadmin/unlock-user/${userId}`, {
          method: "PUT",
        });
      },
      getHeadAdmins: async () => {
        return await request("/v1/superadmin/security/head-admins", {
          method: "GET",
        });
      },
      deleteHeadAdmin: async (id) => {
        return await request(`/v1/superadmin/security/head-admins/${id}`, {
          method: "DELETE",
        });
      },
      getPendingAdmins: async () => {
        return await request("/v1/superadmin/security/pending-admins", {
          method: "GET",
        });
      },
      approveAdmin: async (id) => {
        return await request(`/v1/superadmin/security/approve-admin/${id}`, {
          method: "PUT",
        });
      },
      rejectAdmin: async (id) => {
        return await request(`/v1/superadmin/security/reject-admin/${id}`, {
          method: "DELETE",
        });
      }
    },

    externalCourses: {
      /**
       * Trigger a keyword-based sync pull from Udemy + Coursera (Super Admin only).
       * @param {string} keyword - Search term to pass to both platform APIs
       */
      sync: async (keyword = "programming") => {
        return await request("/v1/superadmin/external-courses/sync", {
          method: "POST",
          body: JSON.stringify({ keyword }),
        });
      },

      /**
       * Paginated read of the ExternalCourseCache (admin console).
       * @param {Object} params - { platform, page, limit, keyword }
       */
      list: async ({ platform, page = 1, limit = 20, keyword } = {}) => {
        const qs = new URLSearchParams();
        if (platform) qs.set("platform", platform);
        if (keyword)  qs.set("keyword",  keyword);
        qs.set("page",  String(page));
        qs.set("limit", String(limit));
        return await request(`/v1/superadmin/external-courses?${qs.toString()}`, { method: "GET" });
      },

      /**
       * Manually register an external course in the cache (Super Admin only).
       * @param {Object} courseData - { title, platform, enrollmentLink, matchedSkills, description, rating, numStudents, imageUrl }
       */
      createManual: async (courseData) => {
        return await request("/v1/superadmin/external-courses/manual", {
          method: "POST",
          body: JSON.stringify(courseData),
        });
      }
    },

    scraper: {
      /**
       * Get live scraper state, scheduler config, model state, and rolling log.
       */
      status: async () => {
        return await request("/v1/superadmin/scraper/status", { method: "GET" });
      },

      /**
       * Update automatic cron job expression.
       * @param {string} expression - Valid 5-field cron string, e.g. every 6 hours
       */
      updateSchedule: async (expression) => {
        return await request("/v1/superadmin/scraper/schedule", {
          method: "POST",
          body: JSON.stringify({ expression }),
        });
      },

      /**
       * Bypass cron constraints — execute an immediate full data harvest.
       */
      runNow: async () => {
        return await request("/v1/superadmin/scraper/run-now", { method: "POST" });
      }
    },

    model: {
      /**
       * Trigger BERT skill-matching model retraining.
       * @param {number} epochs - Number of training epochs (default 5)
       */
      retrain: async (epochs = 5) => {
        return await request("/v1/superadmin/model/retrain", {
          method: "POST",
          body: JSON.stringify({ epochs }),
        });
      }
    }
  },

  courses: {
    /**
     * Public read of the external course cache (student-facing, no auth required).
     * @param {Object} params - { platform, page, limit, keyword }
     */
    external: async ({ platform, page = 1, limit = 20, keyword } = {}) => {
      const qs = new URLSearchParams();
      if (platform) qs.set("platform", platform);
      if (keyword)  qs.set("keyword",  keyword);
      qs.set("page",  String(page));
      qs.set("limit", String(limit));
      return await request(`/v1/courses/external?${qs.toString()}`, { method: "GET" });
    }
  },

  counselor: {
    // --- Dashboard ---
    getStats: async () => {
      return await request("/v1/counselor/stats", { method: "GET" });
    },

    // --- Feature #1: Student Profile Viewer ---
    getStudents: async () => {
      return await request("/v1/counselor/students", { method: "GET" });
    },
    getStudentDetail: async (studentId) => {
      return await request(`/v1/counselor/students/${studentId}/detail`, { method: "GET" });
    },

    // --- Feature #2: Recommendation Control ---
    updateRecommendation: async (data) => {
      return await request("/v1/counselor/recommendation", {
        method: "POST",
        body: JSON.stringify(data),
      });
    },
    reorderRoadmap: async (data) => {
      return await request("/v1/counselor/recommendation/reorder", {
        method: "PUT",
        body: JSON.stringify(data),
      });
    },
    getStudentRoadmap: async (studentId) => {
      return await request(`/v1/counselor/students/${studentId}/roadmap`, { method: "GET" });
    },

    // --- Feature #3: Notes ---
    addNote: async (data) => {
      return await request("/v1/counselor/notes", {
        method: "POST",
        body: JSON.stringify(data),
      });
    },
    getStudentNotes: async (studentId) => {
      return await request(`/v1/counselor/students/${studentId}/notes`, { method: "GET" });
    },

    // --- Feature #4: Messaging ---
    sendMessage: async (data) => {
      return await request("/v1/counselor/messages", {
        method: "POST",
        body: JSON.stringify(data),
      });
    },
    getConversation: async (studentId) => {
      return await request(`/v1/counselor/messages/${studentId}`, { method: "GET" });
    },
    getConversations: async () => {
      return await request("/v1/counselor/conversations", { method: "GET" });
    },

    // --- Feature #5: Analytics ---
    getAnalytics: async () => {
      return await request("/v1/counselor/analytics", { method: "GET" });
    },

    // --- Feature #6: Alerts ---
    getAlerts: async () => {
      return await request("/v1/counselor/alerts", { method: "GET" });
    },

    // --- Feature #7: Report ---
    downloadReport: async (studentId) => {
      const token = localStorage.getItem("nexcareer_token");
      const response = await fetch(`http://localhost:5000/api/v1/counselor/students/${studentId}/report`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error("Failed to generate report");
      return response.blob();
    },

    // --- Feature #8: Student-side ---
    student: {
      getMyNotes: async () => {
        return await request("/v1/counselor/my/notes", { method: "GET" });
      },
      getMyMessages: async () => {
        return await request("/v1/counselor/my/messages", { method: "GET" });
      },
      sendMessage: async (text) => {
        return await request("/v1/counselor/my/messages", {
          method: "POST",
          body: JSON.stringify({ text }),
        });
      },
      getMyRoadmap: async () => {
        return await request("/v1/counselor/my/roadmap", { method: "GET" });
      },
    },
  },

  notifications: {
    list: async ({ search = "", unreadOnly = false } = {}) => {
      const qs = new URLSearchParams();
      if (search) qs.append("search", search);
      if (unreadOnly) qs.append("unreadOnly", "true");
      return await request(`/notifications?${qs.toString()}`, {
        method: "GET",
      });
    },
    markAsRead: async (id) => {
      return await request(`/notifications/${id}/read`, {
        method: "PUT",
      });
    },
    markAllAsRead: async () => {
      return await request("/notifications/read-all", {
        method: "POST",
      });
    },
    broadcast: async (data) => {
      return await request("/notifications/broadcast", {
        method: "POST",
        body: JSON.stringify(data),
      });
    }
  }
};
