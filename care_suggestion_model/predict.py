import pickle
import pandas as pd
from sklearn.metrics.pairwise import cosine_similarity

# Load data
data = pd.read_csv("full_care_dataset.csv.xls")

vectorizer = pickle.load(open("vectorizer.pkl","rb"))
condition_vectors = pickle.load(open("condition_vectors.pkl","rb"))

# User input
user_input = input("Enter symptoms or Disease: ")

# Split input by common separators
inputs = [part.strip() for part in user_input.replace(',', ' and ').split(' and ') if part.strip()]

all_suggestions = set()
condition_suggestions = {}

for inp in inputs:
    # Convert to vector
    input_vector = vectorizer.transform([inp])

    # Calculate similarity
    similarity = cosine_similarity(input_vector, condition_vectors)

    # Find best condition
    best_index = similarity.argmax()
    matched_condition = data.iloc[best_index]['condition']

    print(f"\nMatched Condition for '{inp}':", matched_condition)

    # Get all suggestions for this condition
    suggestions = data[data['condition'] == matched_condition]['suggestion']
    all_suggestions.update(suggestions.unique())
    # Store suggestions by condition
    condition_suggestions.setdefault(matched_condition, set()).update(suggestions.unique())

print("\nCare Suggestions:")
for condition, suggs in condition_suggestions.items():
    print(f"\n{condition}:")
    for s in suggs:
        print("-", s)