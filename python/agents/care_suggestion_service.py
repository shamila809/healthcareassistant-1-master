import pickle
import pandas as pd
import os
from sklearn.metrics.pairwise import cosine_similarity
from pathlib import Path

# Base directory for the python project
BASE_DIR = Path(__file__).resolve().parent.parent

# Path to the care_suggestion_model folder (at project root)
MODEL_DIR = BASE_DIR.parent / 'care_suggestion_model'

class CareSuggestionService:
    def __init__(self):
        self.data_path = MODEL_DIR / 'full_care_dataset.csv.xls'
        self.vectorizer_path = MODEL_DIR / 'vectorizer.pkl'
        self.vectors_path = MODEL_DIR / 'condition_vectors.pkl'
        
        self.data = pd.read_csv(self.data_path)
        self.vectorizer = pickle.load(open(self.vectorizer_path, "rb"))
        self.condition_vectors = pickle.load(open(self.vectors_path, "rb"))

    def get_care_suggestions(self, symptoms_or_disease):
        """
        Takes symptoms or disease keywords and returns structured care suggestions.
        """
        if not symptoms_or_disease:
            return {}

        # Split input by common separators
        inputs = [part.strip() for part in symptoms_or_disease.replace(',', ' and ').split(' and ') if part.strip()]
        
        condition_suggestions = {}

        for inp in inputs:
            # Convert to vector
            input_vector = self.vectorizer.transform([inp])

            # Calculate similarity
            similarity = cosine_similarity(input_vector, self.condition_vectors)

            # Find best condition
            best_index = similarity.argmax()
            matched_condition = self.data.iloc[best_index]['condition']

            # Get all suggestions for this condition
            # The dataset uses 'suggestion' column as seen in predict.py
            suggestions = self.data[self.data['condition'] == matched_condition]['suggestion']
            condition_suggestions[matched_condition] = list(suggestions.unique())

        return condition_suggestions

    def format_suggestions(self, suggestion_map):
        """
        Formats the suggestion dictionary into a readable string.
        """
        if not suggestion_map:
            return "No specific care suggestions found for the given symptoms."

        output = "Care Suggestions (AI Predicted):\n"
        output += "="*30 + "\n"
        
        for condition, suggestions in suggestion_map.items():
            output += f"\nMatched Condition: {condition}\n"
            for s in suggestions:
                output += f"   - {s}\n"
        
        output += "\n" + "-"*40 + "\n"
        output += "Disclaimer: These are AI-predicted suggestions based on symptoms and do not replace professional medical advice."
        
        return output

# Singleton instance
care_service = CareSuggestionService()
