import { tabs } from 'webextension-polyfill';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { getCurrentActiveTab, setLocalStorage } from '../../../utils';
import { createVariant, getVariantsOfTest } from '../../../lib/api';

// Re-export API functions for backward compatibility
export { createVariant, getVariantsOfTest } from '../../../lib/api';

export function useVariantMutation() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (test_id: string) => {
            const token = '';
            const { id } = await getCurrentActiveTab();
            if (!id) throw new Error('No tab found');
            const replay_json = await tabs
                .sendMessage(id, {
                    type: 'getReplayJson',
                })
                .catch((error) => {
                    console.error('Failed to get replay JSON for variant creation:', error);
                    return undefined;
                });

            return createVariant(token, {
                test_id,
                replay_json,
            });
        },
        onSuccess: (variant) => {
            setLocalStorage('variant', variant);
            queryClient.invalidateQueries({
                queryKey: ['variants', variant.test_id],
            });
        },
        retry: false, // Don't retry - if test doesn't exist, retrying won't help
    });
}

export function useGetVariantsOfTest(test_id: string) {
    return useQuery({
        queryKey: ['variants', test_id],
        queryFn: async () => {
            const token = '';
            return getVariantsOfTest(token, test_id);
        },
        staleTime: Number.POSITIVE_INFINITY,
        enabled: !!test_id && test_id.startsWith('tst'),
    });
}
