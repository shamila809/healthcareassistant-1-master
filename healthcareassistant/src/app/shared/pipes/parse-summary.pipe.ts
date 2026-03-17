import { Pipe, PipeTransform } from '@angular/core';

interface SummarySection {
  label: string;
  icon: string;
  content: string;
}

@Pipe({
  name: 'parseSummary',
  standalone: true
})
export class ParseSummaryPipe implements PipeTransform {
  transform(value: string | undefined): SummarySection[] {
    if (!value) return [];

    // 1. Clean up the string: remove markdown bolding characters (**)
    let cleanValue = value.replace(/\*\*/g, '');

    const sections: SummarySection[] = [];
    
    // 2. Define known labels and their icons
    const labelMap: { [key: string]: string } = {
      'Clinical Symptoms': '🩺',
      'Reported Duration': '⏱️',
      'Observed Severity': '📊',
      'Diagnostic Impression': '🧠',
      'Etiology / Probable Cause': '🔍',
      'Plan / Recommendations': '💡',
      'Clinical Notes': '📝'
    };

    const labels = Object.keys(labelMap);
    
    // 3. Create a regex to find all labels
    // We escape special characters in labels and join them with |
    const escapedLabels = labels.map(l => l.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&')).join('|');
    const labelRegex = new RegExp(`(${escapedLabels}):`, 'g');

    // 4. Find all matches and their positions
    const matches = [];
    let match;
    while ((match = labelRegex.exec(cleanValue)) !== null) {
      matches.push({
        label: match[1],
        index: match.index,
        length: match[0].length
      });
    }

    // 5. Extract content between labels
    if (matches.length === 0) {
      // Fallback if no labels found
      return [{ label: 'Notes', icon: '📝', content: cleanValue.trim() }];
    }

    for (let i = 0; i < matches.length; i++) {
      const currentLabel = matches[i].label;
      const start = matches[i].index + matches[i].length;
      const end = (i + 1 < matches.length) ? matches[i + 1].index : cleanValue.length;
      
      let content = cleanValue.substring(start, end).trim();
      
      // Clean up leading/trailing symbols often left by AI (like * or -)
      content = content.replace(/^[*•-]\s*/, '').replace(/\s+[*•-]$/, '');

      sections.push({
        label: currentLabel,
        icon: labelMap[currentLabel] || '📝',
        content: content
      });
    }

    return sections;
  }
}
