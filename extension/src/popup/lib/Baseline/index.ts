import { tabs } from 'webextension-polyfill';

import { useMutation } from '@tanstack/react-query';

import { getCurrentActiveTab, getLocalStorage } from '../../../utils';
import { createBaseline } from '../../../lib/api';

// Re-export API functions for backward compatibility
export { createBaseline } from '../../../lib/api';

export function useBaselineMutation() {
    return useMutation({
        mutationFn: async (test_id: string) => {
            const token = '';

            const botStorage = getLocalStorage(localStorage.bot || '');

            const { id } = await getCurrentActiveTab();

            if (!id) throw new Error('No tab found');

            const html_blob = await tabs
                .sendMessage(id, {
                    type: 'getConversationHTML',
                    selector_id: botStorage?.query_selector,
                })
                .catch((error) => {
                    console.error('Failed to get conversation HTML from tab:', error);
                    return undefined;
                });

            const replay_json = await tabs
                .sendMessage(id, {
                    type: 'getReplayJson',
                })
                .catch((error) => {
                    console.error('Failed to get replay JSON from tab:', error);
                    return undefined;
                });

            return createBaseline(token, {
                test_id,
                name: 'Original Baseline',
                html_blob,
                replay_json,
            });
        },
        onSuccess: (baseline) => {
            console.log('Baseline created successfully:', baseline.id);
        },
        retry: false, // Don't retry - if test doesn't exist, retrying won't help
    });
}
