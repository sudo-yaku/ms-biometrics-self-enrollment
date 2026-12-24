export class ImageS3KeyUtility {
    /**
     * Generate the key for identifying an AWS S3 asset
     *
     * @param enrolleeGuestId the id of the enrollee for whom the photo was taken
     * @returns a unique string usable by S3 for asset identification
     */
    public static deriveImageS3Key(enrolleeGuestId: string): string {
        return `${enrolleeGuestId}/self-enrollment`;
    }
}
