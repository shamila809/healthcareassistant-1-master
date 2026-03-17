import pandas as pd
import os
import sys
import difflib

class KnowledgeAgent:
    def __init__(self, csv_path=None):
        if csv_path is None:
            # Default path relative to project root
            base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
            csv_path = os.path.join(base_dir, "dataset", "medical data.csv")
        
        self.csv_path = csv_path
        self.df = None
        self.load_data()

    def load_data(self):
        """Loads and cleans the medical dataset."""
        try:
            if os.path.exists(self.csv_path):
                self.df = pd.read_csv(self.csv_path)
                # Cleanup: remove empty rows and strip whitespace
                self.df = self.df.dropna(how='all')
                for col in self.df.columns:
                    if self.df[col].dtype == 'object':
                        self.df[col] = self.df[col].str.strip()
                print(f"✅ Loaded {len(self.df)} cases from {self.csv_path}")
            else:
                print(f"⚠️ Warning: Dataset not found at {self.csv_path}")
        except Exception as e:
            print(f"❌ Error loading dataset: {e}")

    def query_knowledge(self, symptoms):
        """Searches for matches based on symptoms."""
        if self.df is None or symptoms is None:
            return []

        # Simple symptom matching
        matches = []
        symp_query = symptoms.lower()
        
        for _, row in self.df.iterrows():
            row_symps = str(row['Symptoms']).lower()
            if any(s in symp_query for s in row_symps.split(',')):
                matches.append(row.to_dict())
        
        # Return top 3 matches
        return matches[:3]

    def get_context_for_ai(self, symptoms):
        """Formats matches into a string for LLM context."""
        matches = self.query_knowledge(symptoms)
        if not matches:
            return "No similar cases found in historical dataset."
        
        context = "Here are similar historical cases for reference:\n"
        for i, m in enumerate(matches, 1):
            context += f"{i}. Symptoms: {m.get('Symptoms')}, Diagnosis: {m.get('Disease')}, Cause: {m.get('Causes')}, Treatment: {m.get('Medicine')}\n"
        return context

    def update_knowledge(self, new_case):
        """Appends a new case to the knowledge base (simulating training)."""
        # new_case expected keys: Name, DateOfBirth, Gender, Symptoms, Causes, Disease, Medicine
        try:
            # Append to CSV
            new_row = pd.DataFrame([new_case])
            new_row.to_csv(self.csv_path, mode='a', header=False, index=False)
            # Reload internal dataframe
            self.load_data()
            return True
        except Exception as e:
            print(f"❌ Error updating knowledge base: {e}")
            return False

if __name__ == "__main__":
    # Test
    ka = KnowledgeAgent()
    print("\nQuerying for 'fever'...")
    print(ka.get_context_for_ai("I have a fever and cough"))
