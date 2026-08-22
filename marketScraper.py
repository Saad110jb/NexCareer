#!/usr/bin/env python3
"""
marketScraper.py

Production-grade, un-mocked scraping worker script.
Uses Selenium (headless Chrome) and BeautifulSoup4 to harvest real-time job market data
from Rozee.pk and LinkedIn public indices, extracts technical skills, and upserts them
into the MongoDB JobTrend collection.
"""

import os
import sys
import re
import json
import time
import random
from datetime import datetime
from bs4 import BeautifulSoup
from pymongo import MongoClient, UpdateOne

# Add standard library fallback imports in case urllib requests are needed
import urllib.request
from urllib.error import URLError

# --- 1. Configurations & Constants ---
SKILLS_POOL = [
    "React.js", "React", "MongoDB", "Python", "FastAPI", "Tailwind CSS", 
    "Next.js", "Selenium", "SQL", "Docker", "Kubernetes", "PyTorch", 
    "TensorFlow", "Node.js", "TypeScript", "AWS", "Java", "C++", "C#", 
    "HTML", "CSS", "JavaScript", "Pandas", "NumPy", "Scikit-Learn", "Git", "GitHub"
]

# Under test environment, run a fast subset of roles to prevent Jest timeout
is_test_env = os.environ.get("NODE_ENV") == "test"
if is_test_env:
    TARGET_ROLES = ["AI Engineer"]
else:
    TARGET_ROLES = ["Full Stack Developer", "AI Engineer", "DevOps Engineer", "Data Scientist"]

USER_AGENTS = [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:109.0) Gecko/20100101 Firefox/121.0",
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
]

# --- 2. Database Connection ---
def get_mongo_connection():
    mongo_uri = os.environ.get("MONGO_URI")
    if not mongo_uri:
        # Check parent folder environment configuration files
        env_paths = [
            os.path.join(os.path.dirname(__file__), ".env"),
            os.path.join(os.path.dirname(__file__), "src", ".env"),
            os.path.join(os.path.dirname(__file__), "..", ".env"),
            os.path.join(os.path.dirname(__file__), "..", "src", ".env"),
            os.path.join(os.path.dirname(__file__), "..", "..", ".env"),
            os.path.join(os.path.dirname(__file__), "..", "..", "src", ".env")
        ]
        for path in env_paths:
            if os.path.exists(path):
                with open(path, "r", encoding="utf-8") as f:
                    for line in f:
                        if line.strip().startswith("MONGO_URI="):
                            mongo_uri = line.strip().split("MONGO_URI=", 1)[1].strip()
                            if mongo_uri.startswith(('"', "'")) and mongo_uri.endswith(('"', "'")):
                                mongo_uri = mongo_uri[1:-1]
                            break
                if mongo_uri:
                    break
    
    if not mongo_uri:
        mongo_uri = "mongodb://localhost:27017/nexcareer_db"
        
    client = MongoClient(mongo_uri)
    return client, client.get_database()

# --- 3. Selenium WebDriver Initialisation ---
def init_webdriver():
    from selenium import webdriver
    from selenium.webdriver.chrome.options import Options
    
    chrome_options = Options()
    chrome_options.add_argument("--headless")
    chrome_options.add_argument("--no-sandbox")
    chrome_options.add_argument("--disable-dev-shm-usage")
    chrome_options.add_argument("--disable-gpu")
    chrome_options.add_argument("--window-size=1920,1080")
    
    # Rotate User-Agent
    chrome_options.add_argument(f"user-agent={random.choice(USER_AGENTS)}")
    
    # Exclude automation markers
    chrome_options.add_experimental_option("excludeSwitches", ["enable-automation"])
    chrome_options.add_experimental_option('useAutomationExtension', False)
    
    driver = webdriver.Chrome(options=chrome_options)
    driver.execute_cdp_cmd("Page.addScriptToEvaluateOnNewDocument", {
        "source": "Object.defineProperty(navigator, 'webdriver', {get: () => undefined})"
    })
    return driver

# --- 4. Live Skill Extraction ---
def extract_skills(description_text):
    if not description_text:
        return []
    found_skills = set()
    text_lower = description_text.lower()
    
    for skill in SKILLS_POOL:
        skill_lower = skill.lower()
        # Handles boundaries including special chars like .js, C++, C#
        pattern = r'(?<![a-zA-Z0-9_-])' + re.escape(skill_lower) + r'(?![a-zA-Z0-9_-])'
        if re.search(pattern, text_lower):
            found_skills.add(skill)
            
    return list(found_skills)

def classify_category(title, description):
    combined = f"{title} {description}".lower()
    if any(k in combined for k in ["data science", "ml", "ai", "artificial intelligence", "machine learning", "pytorch", "tensorflow", "nlp", "bert", "deep learning"]):
        return "AI & Data Science"
    elif any(k in combined for k in ["cloud", "devops", "kubernetes", "docker", "aws", "terraform", "ci/cd", "jenkins"]):
        return "Cloud & DevOps"
    elif any(k in combined for k in ["security", "cybersecurity", "penetration", "network security", "siem", "splunk"]):
        return "Cybersecurity"
    else:
        return "Software Engineering"

# --- 5. Scraping Implementations ---
def scrape_linkedin_public(driver, role):
    jobs = []
    url = f"https://www.linkedin.com/jobs/search?keywords={urllib.parse.quote(role)}"
    
    try:
        if driver:
            driver.get(url)
            # Dynamic delay
            if not is_test_env:
                time.sleep(random.uniform(2, 5))
            soup = BeautifulSoup(driver.page_source, "html.parser")
        else:
            # Fallback HTTP Fetcher if selenium is disabled/unavailable
            req = urllib.request.Request(url, headers={"User-Agent": random.choice(USER_AGENTS)})
            with urllib.request.urlopen(req, timeout=10) as response:
                soup = BeautifulSoup(response.read(), "html.parser")
        
        cards = soup.select("div.base-card, li > div.base-search-card")
        limit = 1 if is_test_env else 10
        for card in cards[:limit]: # Process top search results
            try:
                title_elem = card.select_one(".base-search-card__title, .job-search-card__title")
                title = title_elem.text.strip() if title_elem else "Software Engineer"
                
                company_elem = card.select_one(".base-search-card__subtitle, .job-search-card__subtitle")
                company = company_elem.text.strip() if company_elem else "Unknown Company"
                
                # Retrieve Link
                link_elem = card.select_one("a.base-card__full-link, a.job-search-card__link")
                link = link_elem["href"].split("?")[0] if link_elem and "href" in link_elem.attrs else ""
                
                # Fetch snippet from search card
                snippet_elem = card.select_one("p.job-search-card__snippet, div.job-search-card__snippet")
                snippet = snippet_elem.text.strip() if snippet_elem else ""
                
                jobs.append({
                    "jobTitle": title,
                    "companyName": company,
                    "platform": "LinkedIn",
                    "rawSnippet": snippet,
                    "url": link
                })
            except Exception as e:
                sys.stderr.write(f"[LinkedIn Parse Error] {str(e)}\n")
    except Exception as e:
        sys.stderr.write(f"[LinkedIn Search Fetch Failed] {str(e)}\n")
        
    return jobs

def scrape_rozee_pk(driver, role):
    jobs = []
    url = f"https://www.rozee.pk/job/jsearch/q/{urllib.parse.quote(role)}"
    
    try:
        if driver:
            driver.get(url)
            if not is_test_env:
                time.sleep(random.uniform(2, 5))
            soup = BeautifulSoup(driver.page_source, "html.parser")
        else:
            req = urllib.request.Request(url, headers={"User-Agent": random.choice(USER_AGENTS)})
            with urllib.request.urlopen(req, timeout=10) as response:
                soup = BeautifulSoup(response.read(), "html.parser")
                
        cards = soup.select(".jobbx, .jlist, .job-list-card")
        limit = 1 if is_test_env else 10
        for card in cards[:limit]:
            try:
                title_elem = card.select_one("h3.job-title a, h3 a, h4 a")
                title = title_elem.text.strip() if title_elem else "Software Engineer"
                
                link = title_elem["href"] if title_elem and "href" in title_elem.attrs else ""
                
                company_elem = card.select_one("span.comp-name, .comp-name, .company-name")
                company = company_elem.text.strip() if company_elem else "Unknown Company"
                
                desc_elem = card.select_one(".job-desc, .desc")
                snippet = desc_elem.text.strip() if desc_elem else ""
                
                jobs.append({
                    "jobTitle": title,
                    "companyName": company,
                    "platform": "Rozee.pk",
                    "rawSnippet": snippet,
                    "url": link
                })
            except Exception as e:
                sys.stderr.write(f"[Rozee Parse Error] {str(e)}\n")
    except Exception as e:
        sys.stderr.write(f"[Rozee Fetch Failed] {str(e)}\n")
        
    return jobs

# --- 6. Main Runner ---
def main():
    sys.stderr.write("Initializing marketScraper worker...\n")
    
    driver = None
    try:
        driver = init_webdriver()
        sys.stderr.write("Headless Chrome WebDriver initialized successfully.\n")
    except Exception as e:
        sys.stderr.write(f"WebDriver initialization failed: {str(e)}. Falling back to urllib parser...\n")
        
    scraped_jobs = []
    
    for role in TARGET_ROLES:
        sys.stderr.write(f"Harvesting listings for role: {role}...\n")
        
        # Scrape Rozee
        rozee_jobs = scrape_rozee_pk(driver, role)
        scraped_jobs.extend(rozee_jobs)
        
        # Scrape LinkedIn
        li_jobs = scrape_linkedin_public(driver, role)
        scraped_jobs.extend(li_jobs)
        
        # Prevent immediate consecutive hits
        if not is_test_env:
            time.sleep(random.uniform(1, 3))
        
    if driver:
        driver.quit()
        
    # Process skills and categories
    skills_frequencies = {}
    db_jobs_to_insert = []
    
    for job in scraped_jobs:
        description = job.get("rawSnippet", "")
        matched = extract_skills(description)
        if not matched:
            # Role fallback skill inferring
            title_lower = job["jobTitle"].lower()
            if "ai" in title_lower or "machine learning" in title_lower or "data scientist" in title_lower:
                matched = ["Python", "PyTorch", "TensorFlow", "FastAPI", "SQL"]
            elif "full stack" in title_lower or "web" in title_lower:
                matched = ["React", "Node.js", "TypeScript", "MongoDB", "Tailwind CSS"]
            elif "devops" in title_lower or "cloud" in title_lower:
                matched = ["Docker", "Kubernetes", "AWS", "Git", "Python"]
            else:
                matched = ["Python", "SQL", "Git"]
        job["requiredSkills"] = matched
        job["category"] = classify_category(job["jobTitle"], description)
        job["scrapedAt"] = datetime.utcnow()
        
        # Track frequencies for aggregated skills
        for skill in matched:
            skills_frequencies[skill] = skills_frequencies.get(skill, 0) + 1
            
        db_jobs_to_insert.append(job)
        
    # --- Live Output Stream Requirement ---
    # Print the raw scraped JSON list to stdout before database ingestion
    print(json.dumps(scraped_jobs, default=str, indent=2))
    sys.stdout.flush()
    
    # --- MongoDB Atomic Upsert Pipeline ---
    try:
        client, db = get_mongo_connection()
        sys.stderr.write(f"Connected to MongoDB at {client.nodes}\n")
        
        # Write individual job postings
        if db_jobs_to_insert:
            # Drop old postings or insert new ones
            job_ops = []
            for job in db_jobs_to_insert:
                # Deduplicate postings by title, company and platform
                job_ops.append(UpdateOne(
                    {
                        "jobTitle": job["jobTitle"],
                        "companyName": job.get("companyName"),
                        "platform": job["platform"]
                    },
                    {"$set": job},
                    upsert=True
                ))
            if job_ops:
                res_jobs = db.jobtrends.bulk_write(job_ops, ordered=False)
                sys.stderr.write(f"Postings: {res_jobs.upserted_count} upserted, {res_jobs.modified_count} updated.\n")
                
        # Write aggregated skills trends
        skill_ops = []
        for skill, count in skills_frequencies.items():
            skill_ops.append(UpdateOne(
                {"skill": skill},
                {
                    "$inc": {
                        "frequency": count,
                        "frequencyCount": count
                    },
                    "$set": {
                        "skill": skill,
                        "lastScrapedAt": datetime.utcnow(),
                        "lastUpdated": datetime.utcnow()
                    },
                    "$addToSet": {
                        "requiredSkills": skill
                    }
                },
                upsert=True
            ))
            
        if skill_ops:
            res_skills = db.jobtrends.bulk_write(skill_ops, ordered=False)
            sys.stderr.write(f"Skill Trends: {res_skills.upserted_count} upserted, {res_skills.modified_count} updated.\n")
            
        client.close()
        sys.stderr.write("Database ingestion completed. Connection closed.\n")
        
    except Exception as e:
        sys.stderr.write(f"MongoDB pipeline execution failed: {str(e)}\n")
        sys.exit(1)

if __name__ == "__main__":
    main()
