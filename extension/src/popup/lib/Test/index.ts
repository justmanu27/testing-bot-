import { useNavigate } from 'react-router-dom';
import { tabs } from 'webextension-polyfill';
import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
    generateRandomNumber,
    getLocalStorage,
    setLocalStorage,
    getCurrentActiveTab,
} from '../../../utils';
import { useBaselineMutation } from '../Baseline';
import { useVariantMutation } from '../Variant';
import { createTest, getTestsOfSuite } from '../../../lib/api';

// Re-export API functions for backward compatibility
export { createTest, getTestsOfSuite, getTestName } from '../../../lib/api';

export function useTestMutation(testName: string, navigateTo: string) {
    const navigate = useNavigate();
    const queryClient = useQueryClient();

    const { mutate: mutateVariant } = useVariantMutation();
    const { mutate: mutateBaseline } = useBaselineMutation();

    return useMutation({
        mutationKey: ['tests', getLocalStorage('suite')?.id, getLocalStorage('environment')?.id],
        mutationFn: async () => {
            const token = '';

            const { id } = await getCurrentActiveTab();
            if (!id) throw new Error('No tab found');
            const response = await tabs.sendMessage(id, { type: 'getSuiteId' }).catch((error) => {
                console.error('Failed to get suite ID from tab:', error);
                return undefined;
            });
            const suiteId = response || getLocalStorage('suite')?.id;

            return createTest(token, {
                suite_id: suiteId,
                name: testName,
            });
        },
        onMutate: async () => {
            const { id } = await getCurrentActiveTab();
            if (!id) throw new Error('No tab found');
            const response = await tabs.sendMessage(id, { type: 'getSuiteId' }).catch((error) => {
                console.error('Failed to get suite ID from tab during mutation:', error);
                return undefined;
            });
            const suiteId = response || getLocalStorage('suite')?.id;

            navigateTo.endsWith('dashboard') && navigate(navigateTo);
            await queryClient.cancelQueries({
                queryKey: ['tests', suiteId, getLocalStorage('environment')?.id],
            });
            console.log('queries canceled');
            const previousData = queryClient.getQueryData([
                'tests',
                suiteId,
                getLocalStorage('environment')?.id,
            ]);

            const optimisticTest: Partial<Test> = {
                name: testName,
                id: 'pending',
            };
            const settedData = queryClient.setQueryData(
                ['tests', suiteId, getLocalStorage('environment')?.id],
                (oldData: { data: Test[] }) => {
                    if (!oldData) oldData = getLocalStorage('tests') || { data: [] };
                    return {
                        data: [optimisticTest, ...oldData.data],
                    };
                },
            );
            console.log('onMutate useTestMutation', suiteId, {
                settedData,
            });
            return { previousData };
        },
        onSettled: () => {
            queryClient.invalidateQueries({
                queryKey: [
                    'tests',
                    getLocalStorage('suite')?.id,
                    getLocalStorage('environment')?.id,
                ],
            });
        },
        onSuccess: (createdTest) => {
            console.log('onSuccess useTestMutation', getLocalStorage('suite')?.id);
            setLocalStorage('test', createdTest);

            const previousTests = getLocalStorage('tests')?.data || [];
            setLocalStorage('tests', { data: [createdTest, ...previousTests] });

            mutateVariant(createdTest.id);
            mutateBaseline(createdTest.id);
        },
        onError: (_err, __, context) => {
            queryClient.setQueryData(
                ['tests', getLocalStorage('suite')?.id, getLocalStorage('environment')?.id],
                context?.previousData,
            );
        },

        retry: 3, // Limit retries to prevent infinite loops with stale data
    });
}

export function useGetTestsQuery(suite_id?: string, environment_id?: string) {
    const isMutatingPosts = useIsMutating({
        mutationKey: ['tests', suite_id, environment_id],
    });
    return useQuery({
        queryKey: ['tests', suite_id, environment_id],

        queryFn: async () => {
            if (!suite_id) return { data: [] };
            const token = '';

            return getTestsOfSuite(token, suite_id, environment_id);
        },
        select(data) {
            setLocalStorage('tests', data);
            return data;
        },
        refetchInterval(query) {
            const { data } = query.state.data || {};
            return data?.some((test: Test) => test.recent_test_runs?.[0]?.status === 'Running')
                ? generateRandomNumber(8_000, 10_000)
                : false;
        },
        staleTime: Number.POSITIVE_INFINITY,
        enabled: isMutatingPosts === 0,
    });
}
