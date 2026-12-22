import React from 'react';
import { Button, Group, NumberInput, ScrollArea, Stack, Table, Text } from '@mantine/core';
import { ArrowRight, Users } from 'lucide-react';
import type { UseFormReturnType } from '@mantine/form';
import type { GarminFormValues } from '../garminForm';
import { generatePolishNames } from '../polishNames';

interface AthletesStepProps {
    form: UseFormReturnType<GarminFormValues>;
    onNext: () => void;
    resizeForUserCount: (count: number) => void;
}

export const AthletesStep: React.FC<AthletesStepProps> = ({ form, onNext, resizeForUserCount }) => {
    const { userCount, names } = form.values;

    return (
        <Stack gap="lg" mt="xl" style={{ maxWidth: 700 }}>
            <NumberInput
                label="Number of Users"
                description="1–50 athletes"
                value={userCount}
                onChange={(v) => resizeForUserCount(Number(v) || 1)}
                min={1}
                max={50}
                leftSection={<Users size={16} />}
                size="md"
                error={form.errors.userCount}
            />

            <Group gap="xs">
                <Button
                    variant="light"
                    size="xs"
                    onClick={() => form.setFieldValue('names', generatePolishNames(userCount))}
                >
                    Regenerate names
                </Button>
            </Group>

            <ScrollArea h={320}>
                <Table striped highlightOnHover fontSize="xs">
                    <Table.Thead>
                        <Table.Tr>
                            <Table.Th>#</Table.Th>
                            <Table.Th>Name</Table.Th>
                        </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                        {Array.from({ length: userCount }, (_, i) => (
                            <Table.Tr key={i}>
                                <Table.Td>{i + 1}</Table.Td>
                                <Table.Td>
                                    <Text size="xs" fw={500}>{names[i]?.display || `User ${i + 1}`}</Text>
                                </Table.Td>
                            </Table.Tr>
                        ))}
                    </Table.Tbody>
                </Table>
            </ScrollArea>

            <Group justify="flex-end" mt="xl">
                <Button size="md" color="violet" rightSection={<ArrowRight size={16} />} onClick={onNext}>
                    Next: Schedule
                </Button>
            </Group>
        </Stack>
    );
};
