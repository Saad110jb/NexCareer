const BASE_URL = "http://localhost:5000/api";

/**
 * Standard utility to make HTTP requests with the authorization header automatically attached.
 */
async function request(endpoint, options = {}) {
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

  const response = await fetch(`${BASE_URL}${endpoint}`, config);
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Something went wrong. Please try again.");
  }

  return data;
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
    register: async (name, email, password) => {
      const data = await request("/auth/register", {
        method: "POST",
        body: JSON.stringify({ name, email, password, role: "STUDENT" }),
      });
      if (data.token) {
        localStorage.setItem("nexcareer_token", data.token);
        localStorage.setItem("nexcareer_role", data.role);
      }
      return data;
    },

    /**
     * Terminate active session and clean local state.
     */
    logout: () => {
      localStorage.removeItem("nexcareer_token");
      localStorage.removeItem("nexcareer_role");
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
  },
};

