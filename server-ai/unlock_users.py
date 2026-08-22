import pymongo

client = pymongo.MongoClient('mongodb://localhost:27017/')
db = client['nexcareer_db']

users = list(db['users'].find())
for u in users:
    db['users'].update_one(
        {'_id': u['_id']},
        {
            '$set': {'loginAttempts': 0},
            '$unset': {'lockUntil': ''}
        }
    )

print(f"Successfully unlocked {len(users)} user accounts in nexcareer_db!")
