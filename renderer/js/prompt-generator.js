class PromptGenerator {
    constructor() {
        this.models = {
            structure: ['Claude-Sonnet-4', 'Claude-Sonnet-3.7'],
            prompts: ['Claude-Sonnet-4', 'Claude-Sonnet-3.5', 'Claude-Sonnet-3.7', 'Claude-Haiku-3.5']
        };
        this.currentModelIndex = 0;
        this.generatedPromptHashes = new Set();
        this.promptMode = 'diverse'; // diverse or everyday
    }

    setPromptMode(mode) {
        this.promptMode = mode;
        console.log(`Prompt mode set to: ${mode}`);
    }

    // Everyday objects database
    getEverydayObjects() {
        return {
            kitchen: [
                'coffee mug', 'dinner plate', 'cooking pot', 'kitchen knife', 'cutting board',
                'toaster', 'blender', 'tea kettle', 'spatula', 'measuring cup'
            ],
            living: [
                'sofa cushion', 'table lamp', 'picture frame', 'wall clock', 'bookshelf',
                'coffee table', 'floor rug', 'window curtain', 'throw pillow', 'magazine rack'
            ],
            bedroom: [
                'bed sheet', 'pillow case', 'alarm clock', 'bedside lamp', 'dresser drawer',
                'closet hanger', 'jewelry box', 'mirror frame', 'laundry basket', 'nightstand'
            ],
            bathroom: [
                'bath towel', 'soap dispenser', 'toothbrush holder', 'shower curtain', 'bath mat',
                'medicine cabinet', 'toilet brush', 'tissue box', 'hand mirror', 'waste basket'
            ],
            office: [
                'desk organizer', 'computer mouse', 'keyboard keys', 'notebook', 'pen holder',
                'desk lamp', 'file folder', 'paper clip', 'stapler', 'calculator'
            ],
            outdoor: [
                'garden hose', 'flower pot', 'lawn chair', 'door mat', 'mailbox',
                'garden tool', 'outdoor light', 'bird feeder', 'wind chime', 'patio umbrella'
            ]
        };
    }

    // Generate prompts based on mode
    async generatePromptsForSubtopic(subtopic, count, additionalText = '', addPosition = 'end') {
        if (this.promptMode === 'everyday') {
            return this.generateEverydayPrompts(subtopic, count, additionalText, addPosition);
        } else {
            return this.generateDiversePrompts(subtopic, count, additionalText, addPosition);
        }
    }

    // EVERYDAY MODE: Focus on common objects
    async generateEverydayPrompts(subtopic, count, additionalText, addPosition) {
        const model = this.models.prompts[this.currentModelIndex];
        this.currentModelIndex = (this.currentModelIndex + 1) % this.models.prompts.length;
        
        const everydayObjects = this.getEverydayObjects();
        const allObjects = Object.values(everydayObjects).flat();
        
        const promptTemplate = `Generate ${count} unique photorealistic prompts for: "${subtopic}"
        Focus on EVERYDAY OBJECTS and common household items.
        
        REQUIREMENTS:
        - Use common objects like: ${allObjects.slice(0, 20).join(', ')}
        - NO copyrighted brands or logos
        - Each prompt must describe a different everyday object or scene
        - Include realistic details:
          * Material: wood, plastic, metal, fabric, glass, ceramic
          * Condition: new, used, vintage, worn, clean, dusty
          * Setting: kitchen, living room, bedroom, office, outdoor
          * Lighting: window light, lamp light, morning sun, evening glow
          * Angle: close-up, tabletop view, shelf display, in-use perspective
        
        Make each prompt 25-40 words, focusing on:
        - Common household items
        - Everyday life scenarios
        - Realistic home and office settings
        - Natural wear and usage patterns
        
        Return ${count} prompts in ENGLISH, one per line, no numbering.
        Each must be unique and focus on different everyday objects.`;
        
        try {
            const response = await window.electronAPI.callPoeAPI({
                model: model,
                messages: [{ role: 'user', content: promptTemplate }]
            });
            
            return this.processPromptResponse(response, count, additionalText, addPosition);
        } catch (error) {
            console.error('Error generating everyday prompts:', error);
            throw error;
        }
    }

    // DIVERSE MODE: Original 7 elements
    async generateDiversePrompts(subtopic, count, additionalText, addPosition) {
        const model = this.models.prompts[this.currentModelIndex];
        this.currentModelIndex = (this.currentModelIndex + 1) % this.models.prompts.length;
        
        const promptTemplate = `Generate ${count} unique photorealistic prompts for: "${subtopic}"
        
        REQUIREMENTS - Use ALL 7 DIVERSITY ELEMENTS:
        1. Materials: glass, metal, wood, fabric, stone, plastic, ceramic, leather, crystal, marble
        2. Shape/Form: geometric, organic, abstract, minimal, complex, flowing, angular, curved
        3. Style/Era: modern, vintage, retro, futuristic, classical, minimalist, industrial, rustic
        4. Condition: pristine, weathered, antique, polished, distressed, aged, restored
        5. Color/Finish: matte, glossy, metallic, gradient, monochrome, vibrant, iridescent
        6. Details: intricate patterns, smooth surfaces, textures, ornate elements
        7. Artistic: unique angles, creative composition, dramatic lighting, artistic interpretation
        
        STRICT RULES:
        - NO copyrighted content or brands
        - Each prompt 25-40 words
        - Professional photography quality
        - Maximum diversity between prompts
        
        Return ${count} prompts in ENGLISH, one per line, no numbering.`;
        
        try {
            const response = await window.electronAPI.callPoeAPI({
                model: model,
                messages: [{ role: 'user', content: promptTemplate }]
            });
            
            return this.processPromptResponse(response, count, additionalText, addPosition);
        } catch (error) {
            console.error('Error generating diverse prompts:', error);
            throw error;
        }
    }

    // Process and validate prompt response
    processPromptResponse(response, count, additionalText, addPosition) {
        const prompts = response.split('\n')
            .filter(line => line.trim())
            .map(line => {
                let prompt = line.trim()
                    .replace(/^\d+[\.KATEX_INLINE_CLOSE]\s*/, '')
                    .replace(/^[-*•]\s*/, '')
                    .replace(/^[A-Z]\.\s*/, '');
                
                // Validate and clean
                if (prompt.length > 20 && 
                    !this.containsCopyrightedContent(prompt) &&
                    !prompt.toLowerCase().includes('prompt')) {
                    
                    // Add additional text
                    if (additionalText) {
                        prompt = addPosition === 'start' 
                            ? `${additionalText}, ${prompt}`
                            : `${prompt}, ${additionalText}`;
                    }
                    
                    return prompt;
                }
                return null;
            })
            .filter(prompt => prompt !== null);
        
        // Ensure uniqueness
        const uniquePrompts = [];
        for (const prompt of prompts) {
            const hash = this.hashPrompt(prompt);
            if (!this.generatedPromptHashes.has(hash)) {
                uniquePrompts.push(prompt);
                this.generatedPromptHashes.add(hash);
                if (uniquePrompts.length >= count) break;
            }
        }
        
        return uniquePrompts;
    }

    // Enhanced copyright check
    containsCopyrightedContent(text) {
        const copyrightedTerms = [
            // Brands
            'disney', 'marvel', 'nike', 'adidas', 'coca-cola', 'pepsi', 'apple', 'samsung',
            'microsoft', 'google', 'facebook', 'amazon', 'netflix', 'spotify',
            // Characters
            'mickey', 'batman', 'superman', 'spiderman', 'harry potter', 'pokemon',
            // Games/Movies
            'minecraft', 'fortnite', 'star wars', 'avengers', 'mario', 'zelda'
        ];
        
        const lowerText = text.toLowerCase();
        return copyrightedTerms.some(term => lowerText.includes(term));
    }

    hashPrompt(prompt) {
        const normalized = prompt.toLowerCase()
            .replace(/[^\w\s]/g, '')
            .split(' ')
            .filter(word => word.length > 2)
            .sort()
            .join('');
        
        let hash = 0;
        for (let i = 0; i < normalized.length; i++) {
            const char = normalized.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash;
        }
        
        return hash.toString();
    }

    clearCache() {
        this.generatedPromptHashes.clear();
        this.currentModelIndex = 0;
        console.log('Prompt generator cache cleared');
    }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = PromptGenerator;
}