/**
 * Pre-written dummy challenge bank.
 * Used as a fallback when the AI service is unavailable.
 * Each entry targets a specific language and is solvable in 4-5 lines.
 */
const DUMMY_CHALLENGES = {
  python: [
    {
      title: "Sum of Even Numbers",
      subtitle: "Filter a list and compute a conditional sum.",
      task_details:
        "Write a function sum_evens(numbers) that takes a list of integers and returns the sum of all even numbers in the list.\n\nIf the list is empty or contains no even numbers, return 0.",
      function_signature: "def sum_evens(numbers):",
      starter_code:
        'def sum_evens(numbers):\n    """\n    Return the sum of all even numbers in the list.\n    """\n    pass  # Write your solution here (4-5 lines)',
      input_example: [1, 2, 3, 4, 5, 6],
      model_answer:
        'def sum_evens(numbers):\n    """\n    Return the sum of all even numbers in the list.\n    """\n    return sum(n for n in numbers if n % 2 == 0)',
      hidden_test_input: [10, 15, 20, 25, 30],
      expected_output: "60",
      tags: ["Lists", "List Comprehension"],
    },
    {
      title: "Word Frequency Counter",
      subtitle: "Build a frequency dictionary from a list of words.",
      task_details:
        "Write a function word_count(words) that takes a list of strings and returns a dictionary mapping each unique word to the number of times it appears.\n\nThe comparison should be case-insensitive (e.g. 'Hello' and 'hello' count as the same word).",
      function_signature: "def word_count(words):",
      starter_code:
        'def word_count(words):\n    """\n    Return a dict of word -> frequency (case-insensitive).\n    """\n    pass  # Write your solution here (4-5 lines)',
      model_answer:
        'def word_count(words):\n    """\n    Return a dict of word -> frequency (case-insensitive).\n    """\n    freq = {}\n    for w in words:\n        key = w.lower()\n        freq[key] = freq.get(key, 0) + 1\n    return freq',
      hidden_test_input: ["apple", "Banana", "apple", "cherry", "banana"],
      expected_output: "{'apple': 2, 'banana': 2, 'cherry': 1}",
      tags: ["Dictionaries", "Loops"],
    },
  ],

  cpp: [
    {
      title: "Count Positive Numbers",
      subtitle: "Iterate a vector and apply a conditional count.",
      task_details:
        "Write a function countPositive(nums) that takes a vector of integers and returns the count of positive numbers (greater than zero).\n\nZero should NOT be counted as positive.",
      function_signature: "int countPositive(vector<int> nums) {",
      starter_code:
        "#include <vector>\nusing namespace std;\n\nint countPositive(vector<int> nums) {\n    // Return count of numbers greater than zero\n    // Write your solution here (4-5 lines)\n}",
      model_answer:
        "#include <vector>\nusing namespace std;\n\nint countPositive(vector<int> nums) {\n    int count = 0;\n    for (int n : nums)\n        if (n > 0) count++;\n    return count;\n}",
      hidden_test_input: [-3, -1, 0, 2, 5, 7],
      expected_output: "3",
      tags: ["Loops", "Functions"],
    },
    {
      title: "Find the Maximum Element",
      subtitle: "Traverse an array and track a running maximum.",
      task_details:
        "Write a function findMax(arr) that takes a vector of integers and returns the largest element.\n\nYou may assume the vector is non-empty.",
      function_signature: "int findMax(vector<int> arr) {",
      starter_code:
        "#include <vector>\nusing namespace std;\n\nint findMax(vector<int> arr) {\n    // Return the maximum element\n    // Write your solution here (4-5 lines)\n}",
      model_answer:
        "#include <vector>\nusing namespace std;\n\nint findMax(vector<int> arr) {\n    int maxVal = arr[0];\n    for (int x : arr)\n        if (x > maxVal) maxVal = x;\n    return maxVal;\n}",
      hidden_test_input: [3, 9, 1, 7, 2],
      expected_output: "9",
      tags: ["Loops", "Data Structures"],
    },
  ],

  java: [
    {
      title: "Reverse a String",
      subtitle: "Use a loop or StringBuilder to reverse character order.",
      task_details:
        "Write a static method reverseString(s) inside the Solution class that takes a String and returns it reversed.\n\nDo NOT use StringBuilder.reverse() — implement the reversal manually.",
      function_signature: "public static String reverseString(String s) {",
      starter_code:
        'public class Solution {\n    public static String reverseString(String s) {\n        // Return the reversed string (no StringBuilder.reverse())\n        // Write your solution here (4-5 lines)\n    }\n}',
      model_answer:
        'public class Solution {\n    public static String reverseString(String s) {\n        String result = "";\n        for (int i = s.length() - 1; i >= 0; i--)\n            result += s.charAt(i);\n        return result;\n    }\n}',
      hidden_test_input: "NexCareer",
      expected_output: '"reeraCrexN"',
      tags: ["Loops", "String Manipulation"],
    },
    {
      title: "Sum of Array Elements",
      subtitle: "Iterate through an int array and accumulate a total.",
      task_details:
        "Write a static method sumArray(arr) inside the Solution class that takes an int array and returns the sum of all its elements.\n\nReturn 0 for an empty array.",
      function_signature: "public static int sumArray(int[] arr) {",
      starter_code:
        "public class Solution {\n    public static int sumArray(int[] arr) {\n        // Return the sum of all elements\n        // Write your solution here (4-5 lines)\n    }\n}",
      model_answer:
        "public class Solution {\n    public static int sumArray(int[] arr) {\n        int total = 0;\n        for (int x : arr)\n            total += x;\n        return total;\n    }\n}",
      hidden_test_input: [5, 10, 15, 20],
      expected_output: "50",
      tags: ["Loops", "Functions"],
    },
  ],

  javascript: [
    {
      title: "Filter Words by Length",
      subtitle: "Use array methods to filter strings based on a condition.",
      task_details:
        "Write a function filterByLength(words, minLen) that takes an array of strings and a minimum length, and returns a new array containing only the words whose length is greater than or equal to minLen.",
      function_signature: "function filterByLength(words, minLen) {",
      starter_code:
        "function filterByLength(words, minLen) {\n    // Return words with length >= minLen\n    // Write your solution here (4-5 lines)\n}",
      model_answer:
        "function filterByLength(words, minLen) {\n    return words.filter(word => word.length >= minLen);\n}",
      hidden_test_input: { words: ["hi", "hello", "world", "JS", "code"], minLen: 4 },
      expected_output: '["hello", "world", "code"]',
      tags: ["Functions", "List Comprehension"],
    },
    {
      title: "Count Occurrences in Array",
      subtitle: "Build a frequency map using a plain object.",
      task_details:
        "Write a function countOccurrences(arr) that takes an array of values and returns an object (dictionary) where each key is a unique element and its value is the number of times it appears.",
      function_signature: "function countOccurrences(arr) {",
      starter_code:
        "function countOccurrences(arr) {\n    // Return an object mapping each element to its count\n    // Write your solution here (4-5 lines)\n}",
      model_answer:
        "function countOccurrences(arr) {\n    const freq = {};\n    for (const item of arr)\n        freq[item] = (freq[item] || 0) + 1;\n    return freq;\n}",
      hidden_test_input: ["a", "b", "a", "c", "b", "a"],
      expected_output: '{ a: 3, b: 2, c: 1 }',
      tags: ["Dictionaries", "Loops"],
    },
  ],

  c: [
    {
      title: "Sum Array Elements",
      subtitle: "Loop through an int array using pointer arithmetic or indexing.",
      task_details:
        "Write a function sumArray(arr, n) that takes an integer array and its size n, and returns the sum of all elements.\n\nReturn 0 for an empty array (n == 0).",
      function_signature: "int sumArray(int arr[], int n) {",
      starter_code:
        "#include <stdio.h>\n\nint sumArray(int arr[], int n) {\n    // Return the sum of all elements\n    // Write your solution here (4-5 lines)\n}",
      model_answer:
        "#include <stdio.h>\n\nint sumArray(int arr[], int n) {\n    int total = 0;\n    for (int i = 0; i < n; i++)\n        total += arr[i];\n    return total;\n}",
      hidden_test_input: [4, 8, 15, 16, 23, 42],
      expected_output: "108",
      tags: ["Loops", "Functions"],
    },
  ],
};

/**
 * Returns a random dummy challenge for the given language.
 * Falls back to Python if the language has no challenges.
 * @param {string} language - e.g. "python", "cpp", "java", "javascript", "c"
 * @returns {object} A challenge object ready to send to the client
 */
function getRandomDummyChallenge(language = "python") {
  const pool = DUMMY_CHALLENGES[language] || DUMMY_CHALLENGES.python;
  return pool[Math.floor(Math.random() * pool.length)];
}

module.exports = { getRandomDummyChallenge };
